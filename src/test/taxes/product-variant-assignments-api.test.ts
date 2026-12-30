/**
 * Phase 4 (US2) Tests: Product & Variant Tax Assignment API/DTO Validation & Audit Logging
 */

import 'dotenv/config'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { SaveProductTaxAssignmentsSchema, SaveVariantTaxAssignmentsSchema } from '@/modules/taxes/schemas/tax.schema'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { TaxResolutionService } from '@/modules/taxes/services/tax-resolution.service'
import { TaxNotFoundError, TaxValidationError } from '@/modules/taxes/types/tax.errors'

describe('US2: Product & Variant Tax Assignment API Contracts & Audit', () => {
  let companyId: bigint
  let categoryId: bigint
  let uomId: bigint
  let taxTypeId: number
  let taxCategoryId: number
  let employeeId: bigint
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`

  let taxId: string
  let productId: bigint
  let variantId: bigint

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

    const tax = await TaxManagementService.createTax(
      companyId,
      {
        code: `US2API_${suffix}`.slice(0, 40),
        name: 'US2 API VAT 14%',
        taxTypeId,
        taxCategoryId,
        calculationMethod: 'PERCENTAGE',
        isCompound: false,
        calculationSequence: 100,
        initialRate: { rate: '14', effectiveFrom: '2026-01-01' },
      },
      employeeId,
    )
    taxId = tax.id

    const prod = await prisma.product.create({
      data: {
        companyId,
        productCode: `P_US2A_${suffix}`.slice(0, 40),
        name: 'US2 API Product',
        categoryId,
        baseUomId: uomId,
        primarySku: `SKU_US2A_${suffix}`.slice(0, 50),
        hasVariants: true,
      },
    })
    productId = prod.id

    const variant = await prisma.productVariant.create({
      data: {
        companyId,
        productId,
        variantCode: `V_US2A_${suffix}`.slice(0, 40),
        variantName: 'US2 API Variant',
        sku: `SKUV_US2A_${suffix}`.slice(0, 50),
      },
    })
    variantId = variant.id
  })

  afterAll(async () => {
    await prisma.variantTax.deleteMany({ where: { productVariantId: variantId } })
    await prisma.productTax.deleteMany({ where: { productId } })
    await prisma.productVariant.delete({ where: { id: variantId } })
    await prisma.product.delete({ where: { id: productId } })
    await prisma.taxRate.deleteMany({ where: { taxId: BigInt(taxId) } })
    await prisma.tax.delete({ where: { id: BigInt(taxId) } })
    await prisma.$disconnect()
  })

  it('rejects assignment items specifying both or neither taxId and taxGroupId', () => {
    const both = SaveProductTaxAssignmentsSchema.safeParse({
      assignments: [{ taxId: '1', taxGroupId: '00000000-0000-0000-0000-000000000001', priority: 10, isActive: true }],
    })
    expect(both.success).toBe(false)

    const neither = SaveVariantTaxAssignmentsSchema.safeParse({
      taxAssignmentMode: 'OVERRIDE',
      assignments: [{ priority: 10, isActive: true }],
    })
    expect(neither.success).toBe(false)
  })

  it('persists product and variant assignments with audit logs and rejects inactive tax assignment', async () => {
    const savedProd = await TaxResolutionService.saveProductTaxAssignments(
      companyId,
      productId.toString(),
      { assignments: [{ taxId, priority: 10, isActive: true }] },
      employeeId,
    )
    expect(savedProd.assignments).toHaveLength(1)
    expect(savedProd.effectiveTaxes).toHaveLength(1)

    const savedVar = await TaxResolutionService.saveVariantTaxAssignments(
      companyId,
      variantId.toString(),
      { taxAssignmentMode: 'OVERRIDE', assignments: [] },
      employeeId,
    )
    expect(savedVar.taxAssignmentMode).toBe('OVERRIDE')
    expect(savedVar.effectiveTaxes).toHaveLength(0)

    const audits = await prisma.taxAuditLog.findMany({
      where: {
        companyId,
        action: 'ASSIGNMENT_UPDATE',
        entityId: { in: [productId.toString(), variantId.toString()] },
      },
    })
    expect(audits.length).toBeGreaterThanOrEqual(2)

    await expect(
      TaxResolutionService.saveProductTaxAssignments(
        companyId,
        '999999999999',
        { assignments: [] },
        employeeId,
      ),
    ).rejects.toThrow(TaxNotFoundError)

    await TaxManagementService.deactivateTax(companyId, taxId, 'inactive check', employeeId)
    await expect(
      TaxResolutionService.saveProductTaxAssignments(
        companyId,
        productId.toString(),
        { assignments: [{ taxId, priority: 10, isActive: true }] },
        employeeId,
      ),
    ).rejects.toThrow(TaxValidationError)
  })
})
