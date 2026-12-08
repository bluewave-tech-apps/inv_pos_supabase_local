/**
 * Phase 5 (US3) Integration Tests: Authoritative Tax Calculation Service & Resolution API
 * Verifies DB-backed batched resolution, fail-closed missing rates, and deterministic versioned output.
 */

import 'dotenv/config'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { TaxCalculationService } from '@/modules/taxes/services/tax-calculation.service'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { TaxResolutionService } from '@/modules/taxes/services/tax-resolution.service'
import { NoEffectiveTaxRateError } from '@/modules/taxes/types/tax.errors'
import { expectDecimalEqual } from './test-helpers'

describe('US3: Tax Calculation Engine Integration & Fail-Closed Rates', () => {
  let companyId: bigint
  let categoryId: bigint
  let uomId: bigint
  let taxTypeId: number
  let taxCategoryId: number
  let employeeId: bigint
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`

  let vatId: string
  let noRateTaxId: string
  let productTaxedId: bigint
  let productMissingRateId: bigint

  beforeAll(async () => {
    const company = await prisma.company.findFirst({ orderBy: { id: 'asc' }, select: { id: true } })
    companyId = company!.id
    const cat = await prisma.productCategory.findFirst({ where: { companyId, deletedAt: null }, select: { id: true } })
    const uom = await prisma.unitOfMeasure.findFirst({ where: { isActive: true }, select: { id: true } })
    const tt = await prisma.taxType.findFirst({ select: { id: true } })
    const tc = await prisma.taxCategory.findFirst({ select: { id: true } })
    const emp = await prisma.employee.findFirst({ select: { id: true } })

    categoryId = cat!.id
    uomId = uom!.id
    taxTypeId = tt!.id
    taxCategoryId = tc!.id
    employeeId = emp!.id

    const vat = await TaxManagementService.createTax(
      companyId,
      {
        code: `US3_VAT_${suffix}`.slice(0, 40),
        name: 'US3 VAT 14%',
        taxTypeId,
        taxCategoryId,
        calculationMethod: 'PERCENTAGE',
        isCompound: false,
        calculationSequence: 100,
        initialRate: { rate: '14', effectiveFrom: '2026-01-01' },
      },
      employeeId,
    )
    vatId = vat.id

    const noRate = await TaxManagementService.createTax(
      companyId,
      {
        code: `US3_NORATE_${suffix}`.slice(0, 40),
        name: 'US3 Missing Rate Tax',
        taxTypeId,
        taxCategoryId,
        calculationMethod: 'PERCENTAGE',
        isCompound: false,
        calculationSequence: 100,
      },
      employeeId,
    )
    noRateTaxId = noRate.id

    const p1 = await prisma.product.create({
      data: {
        companyId,
        productCode: `P_US3_1_${suffix}`.slice(0, 40),
        name: 'US3 Taxed Product',
        categoryId,
        baseUomId: uomId,
        primarySku: `SKU_US3_1_${suffix}`.slice(0, 50),
      },
    })
    productTaxedId = p1.id
    await TaxResolutionService.saveProductTaxAssignments(
      companyId,
      p1.id.toString(),
      { assignments: [{ taxId: vatId, priority: 10, isActive: true }] },
      employeeId,
    )

    const p2 = await prisma.product.create({
      data: {
        companyId,
        productCode: `P_US3_2_${suffix}`.slice(0, 40),
        name: 'US3 Missing Rate Product',
        categoryId,
        baseUomId: uomId,
        primarySku: `SKU_US3_2_${suffix}`.slice(0, 50),
      },
    })
    productMissingRateId = p2.id
    await TaxResolutionService.saveProductTaxAssignments(
      companyId,
      p2.id.toString(),
      { assignments: [{ taxId: noRateTaxId, priority: 10, isActive: true }] },
      employeeId,
    )
  })

  afterAll(async () => {
    await prisma.productTax.deleteMany({
      where: { productId: { in: [productTaxedId, productMissingRateId] } },
    })
    await prisma.product.deleteMany({
      where: { id: { in: [productTaxedId, productMissingRateId] } },
    })
    await prisma.taxRate.deleteMany({ where: { taxId: { in: [BigInt(vatId), BigInt(noRateTaxId)] } } })
    await prisma.tax.deleteMany({ where: { id: { in: [BigInt(vatId), BigInt(noRateTaxId)] } } })
    await prisma.$disconnect()
  })

  it('produces deterministic versioned tax calculation from DB assignments', async () => {
    const req = {
      companyId: companyId.toString(),
      transactionDate: '2026-06-15',
      transactionType: 'SALES_ORDER' as const,
      currencyCode: 'EGP',
      lines: [
        {
          lineId: 'line-1',
          productId: productTaxedId.toString(),
          quantity: '3',
          unitPrice: '100.0000',
          pricingModeOverride: 'EXCLUSIVE' as const,
        },
      ],
    }

    const r1 = await TaxCalculationService.calculateDocument(req)
    const r2 = await TaxCalculationService.calculateDocument(req)
    expect(r1.calculationVersion).toBe('1.0')
    expectDecimalEqual(r1.taxableSubtotal, '300.0000')
    expectDecimalEqual(r1.taxTotal, '42.0000')
    expectDecimalEqual(r1.grandTotal, '342.0000')
    expect(r1.taxSummary).toEqual(r2.taxSummary)
  })

  it('fails closed when an active assigned tax has no effective rate on transactionDate', async () => {
    await expect(
      TaxCalculationService.calculateDocument({
        companyId: companyId.toString(),
        transactionDate: '2026-06-15',
        transactionType: 'POS_SALE',
        currencyCode: 'EGP',
        lines: [
          {
            lineId: 'line-1',
            productId: productMissingRateId.toString(),
            quantity: '1',
            unitPrice: '100.0000',
          },
        ],
      }),
    ).rejects.toThrow(NoEffectiveTaxRateError)
  })
})
