/**
 * Phase 4 (US2) Tests: Product Multi-Tax & Tax Group Assignments,
 * Variant INHERIT vs OVERRIDE vs Explicit Zero-Tax Empty Override,
 * and Legacy TaxStorageService Backward Compatibility.
 */

import 'dotenv/config'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { TaxStorageService } from '@/modules/products/services/tax-storage.service'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { TaxResolutionService } from '@/modules/taxes/services/tax-resolution.service'
import { CrossCompanyTaxError } from '@/modules/taxes/types/tax.errors'

describe('US2: Product & Variant Tax Resolution (Inherit, Override, Zero-Tax)', () => {
  let companyAId: bigint
  let companyBId: bigint
  let categoryId: bigint
  let uomId: bigint
  let taxTypeId: number
  let taxCategoryId: number
  let employeeId: bigint
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 1000)}`

  let vatId: string
  let exciseId: string
  let groupId: string
  let productId: bigint
  let variantInheritId: bigint
  let variantOverrideTaxId: bigint
  let variantZeroTaxId: bigint

  beforeAll(async () => {
    const companies = await prisma.company.findMany({
      orderBy: { id: 'asc' },
      take: 2,
      select: { id: true },
    })
    companyAId = companies[0].id
    companyBId = companies.length >= 2 ? companies[1].id : companies[0].id

    const cat = await prisma.productCategory.findFirst({
      where: { companyId: companyAId, deletedAt: null },
      select: { id: true },
    })
    const uom = await prisma.unitOfMeasure.findFirst({
      where: { isActive: true },
      select: { id: true },
    })
    const tt = await prisma.taxType.findFirst({ select: { id: true } })
    const tc = await prisma.taxCategory.findFirst({ select: { id: true } })
    const emp = await prisma.employee.findFirst({ select: { id: true } })

    categoryId = cat!.id
    uomId = uom!.id
    taxTypeId = tt!.id
    taxCategoryId = tc!.id
    employeeId = emp!.id

    const vat = await TaxManagementService.createTax(
      companyAId,
      {
        code: `US2_VAT_${suffix}`.slice(0, 40),
        name: 'US2 VAT 14%',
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

    const excise = await TaxManagementService.createTax(
      companyAId,
      {
        code: `US2_EXC_${suffix}`.slice(0, 40),
        name: 'US2 Excise 5%',
        taxTypeId,
        taxCategoryId,
        calculationMethod: 'PERCENTAGE',
        isCompound: false,
        calculationSequence: 200,
        initialRate: { rate: '5', effectiveFrom: '2026-01-01' },
      },
      employeeId,
    )
    exciseId = excise.id

    const grp = await TaxManagementService.createTaxGroup(
      companyAId,
      {
        code: `US2_GRP_${suffix}`.slice(0, 40),
        name: 'US2 Bundle',
        items: [
          { taxId: vatId, sequence: 100, isActive: true },
          { taxId: exciseId, sequence: 200, isActive: true },
        ],
      },
      employeeId,
    )
    groupId = grp.id

    const prod = await prisma.product.create({
      data: {
        companyId: companyAId,
        productCode: `P_US2_${suffix}`.slice(0, 40),
        name: 'US2 Tax Test Product',
        categoryId,
        baseUomId: uomId,
        primarySku: `SKU_US2_${suffix}`.slice(0, 50),
        hasVariants: true,
      },
    })
    productId = prod.id

    const vInherit = await prisma.productVariant.create({
      data: {
        companyId: companyAId,
        productId,
        variantCode: `VI_${suffix}`.slice(0, 40),
        variantName: 'Inherit Variant',
        sku: `SKUI_${suffix}`.slice(0, 50),
        taxAssignmentMode: 'INHERIT',
      },
    })
    variantInheritId = vInherit.id

    const vOverride = await prisma.productVariant.create({
      data: {
        companyId: companyAId,
        productId,
        variantCode: `VO_${suffix}`.slice(0, 40),
        variantName: 'Override 5% Variant',
        sku: `SKUO_${suffix}`.slice(0, 50),
        taxAssignmentMode: 'OVERRIDE',
      },
    })
    variantOverrideTaxId = vOverride.id

    const vZero = await prisma.productVariant.create({
      data: {
        companyId: companyAId,
        productId,
        variantCode: `VZ_${suffix}`.slice(0, 40),
        variantName: 'Zero-Tax Variant',
        sku: `SKUZ_${suffix}`.slice(0, 50),
        taxAssignmentMode: 'OVERRIDE',
      },
    })
    variantZeroTaxId = vZero.id
  })

  afterAll(async () => {
    await prisma.variantTax.deleteMany({
      where: { productVariantId: { in: [variantInheritId, variantOverrideTaxId, variantZeroTaxId] } },
    })
    await prisma.productTax.deleteMany({ where: { productId } })
    await prisma.productVariant.deleteMany({ where: { productId } })
    await prisma.product.delete({ where: { id: productId } })
    await prisma.taxGroupItem.deleteMany({ where: { taxGroupId: groupId } })
    await prisma.taxGroup.delete({ where: { id: groupId } })
    await prisma.taxRate.deleteMany({ where: { taxId: { in: [BigInt(vatId), BigInt(exciseId)] } } })
    await prisma.tax.deleteMany({ where: { id: { in: [BigInt(vatId), BigInt(exciseId)] } } })
    await prisma.$disconnect()
  })

  it('resolves product tax group, variant INHERIT, variant OVERRIDE, and explicit empty OVERRIDE (zero tax)', async () => {
    await TaxResolutionService.saveProductTaxAssignments(
      companyAId,
      productId.toString(),
      {
        assignments: [{ taxGroupId: groupId, priority: 100, isActive: true }],
      },
      employeeId,
    )

    await TaxResolutionService.saveVariantTaxAssignments(
      companyAId,
      variantOverrideTaxId.toString(),
      {
        taxAssignmentMode: 'OVERRIDE',
        assignments: [{ taxId: exciseId, priority: 100, isActive: true }],
      },
      employeeId,
    )

    await TaxResolutionService.saveVariantTaxAssignments(
      companyAId,
      variantZeroTaxId.toString(),
      {
        taxAssignmentMode: 'OVERRIDE',
        assignments: [],
      },
      employeeId,
    )

    // 1. Variant INHERIT gets both VAT (14%) and Excise (5%)
    const resInherit = await TaxResolutionService.resolveForLine({
      companyId: companyAId.toString(),
      productId: productId.toString(),
      productVariantId: variantInheritId.toString(),
      transactionDate: '2026-06-15',
      currencyCode: 'EGP',
      transactionType: 'POS_SALE',
    })
    expect(resInherit.assignmentMode).toBe('INHERIT')
    expect(resInherit.effectiveTaxes).toHaveLength(2)
    expect(resInherit.effectiveTaxes.map((t) => t.taxId)).toEqual([vatId, exciseId])

    // 2. Variant OVERRIDE with single tax gets ONLY Excise (5%)
    const resOverride = await TaxResolutionService.resolveForLine({
      companyId: companyAId.toString(),
      productId: productId.toString(),
      productVariantId: variantOverrideTaxId.toString(),
      transactionDate: '2026-06-15',
      currencyCode: 'EGP',
      transactionType: 'POS_SALE',
    })
    expect(resOverride.assignmentMode).toBe('OVERRIDE')
    expect(resOverride.effectiveTaxes).toHaveLength(1)
    expect(resOverride.effectiveTaxes[0].taxId).toBe(exciseId)
    expect(resOverride.effectiveTaxes[0].rate).toBe('5.000000')

    // 3. Variant OVERRIDE with empty list resolves to ZERO taxes (never falls back to product)
    const resZero = await TaxResolutionService.resolveForLine({
      companyId: companyAId.toString(),
      productId: productId.toString(),
      productVariantId: variantZeroTaxId.toString(),
      transactionDate: '2026-06-15',
      currencyCode: 'EGP',
      transactionType: 'POS_SALE',
    })
    expect(resZero.assignmentMode).toBe('OVERRIDE')
    expect(resZero.inheritedTaxes).toHaveLength(2)
    expect(resZero.variantOverrideTaxes).toHaveLength(0)
    expect(resZero.effectiveTaxes).toHaveLength(0)

    // 4. Backward compatibility: TaxStorageService delegates cleanly
    const legacyRes = await TaxStorageService.resolveEffectiveTax(
      companyAId,
      productId.toString(),
      variantZeroTaxId.toString(),
    )
    expect(legacyRes.hasTax).toBe(false)
    expect(legacyRes.isOverride).toBe(true)

    const legacyInherit = await TaxStorageService.resolveEffectiveTax(
      companyAId,
      productId.toString(),
      variantInheritId.toString(),
    )
    expect(legacyInherit.hasTax).toBe(true)
    expect(legacyInherit.taxId).toBe(vatId)
  })

  it('rejects cross-company tax assignments on products', async () => {
    if (companyBId === companyAId) return

    const otherTax = await TaxManagementService.createTax(
      companyBId,
      {
        code: `US2_B_${suffix}`.slice(0, 40),
        name: 'Company B Tax',
        taxTypeId,
        taxCategoryId,
        calculationMethod: 'PERCENTAGE',
        isCompound: false,
        calculationSequence: 100,
      },
      employeeId,
    )

    try {
      await expect(
        TaxResolutionService.saveProductTaxAssignments(
          companyAId,
          productId.toString(),
          {
            assignments: [{ taxId: otherTax.id, priority: 100, isActive: true }],
          },
          employeeId,
        ),
      ).rejects.toThrow(CrossCompanyTaxError)
    } finally {
      await prisma.tax.delete({ where: { id: BigInt(otherTax.id) } })
    }
  })
})
