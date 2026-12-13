import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  TaxStorageService,
  TaxStorageError,
} from '@/modules/products/services/tax-storage.service'
import { ProductsService } from '@/modules/products/services/products.service'

describe('Tax Inheritance, Variant Overrides & Storage Compliance (User Story 6)', () => {
  let testCompanyId: bigint
  let testCategoryId: bigint
  let testUomId: bigint
  let standardTaxId: bigint
  let zeroTaxId: bigint
  let testProductId: string
  let inheritedVariantId: bigint
  let overrideVariantId: bigint

  beforeAll(async () => {
    const branch = await prisma.branch.findFirst({ where: { isActive: true, company: { code: { not: 'TEST-ORG-CO' } } } })
    if (!branch) throw new Error('No branch found for test')
    testCompanyId = branch.companyId

    const cat = await prisma.productCategory.create({
      data: {
        companyId: testCompanyId,
        code: `CAT-TAX-${Date.now()}`,
        name: 'Tax & Storage Test Category',
      },
    })
    testCategoryId = cat.id

    const uom = await prisma.unitOfMeasure.findFirst({ where: { isActive: true } })
    if (!uom) throw new Error('No active UOM found')
    testUomId = uom.id

    // Find or create test taxes
    const jurisdiction = await prisma.taxJurisdiction.findFirst()
    const taxType = await prisma.taxType.findFirst()
    const taxCat = await prisma.taxCategory.findFirst()

    if (!jurisdiction || !taxType || !taxCat) {
      throw new Error('Tax jurisdiction, type, or category missing')
    }

    const stdTax = await prisma.tax.create({
      data: {
        companyId: testCompanyId,
        jurisdictionId: jurisdiction.id,
        taxTypeId: taxType.id,
        taxCategoryId: taxCat.id,
        code: `TAX-STD-${Date.now()}`,
        name: 'Standard 15% VAT',
        taxRates: {
          create: {
            companyId: testCompanyId,
            rate: 15.0,
            effectiveFrom: new Date('2020-01-01'),
          },
        },
      },
    })
    standardTaxId = stdTax.id

    const zeroTax = await prisma.tax.create({
      data: {
        companyId: testCompanyId,
        jurisdictionId: jurisdiction.id,
        taxTypeId: taxType.id,
        taxCategoryId: taxCat.id,
        code: `TAX-ZERO-${Date.now()}`,
        name: 'Zero-Rated 0% VAT',
        taxRates: {
          create: {
            companyId: testCompanyId,
            rate: 0.0,
            effectiveFrom: new Date('2020-01-01'),
          },
        },
      },
    })
    zeroTaxId = zeroTax.id

    // Create product with defaultTaxId = standardTaxId
    const product = await ProductsService.createProduct(testCompanyId, null, {
      productCode: `PRD-TAX-${Date.now()}`,
      name: 'Cold Chain Tax Item',
      categoryId: testCategoryId.toString(),
      baseUomId: testUomId.toString(),
      primarySku: `SKU-TAX-${Date.now()}`,
      productType: 'STOCKABLE',
      hasVariants: true,
      defaultTaxId: standardTaxId.toString(),
      requiresRefrigeration: true,
      minStorageTemp: 2,
      maxStorageTemp: 8,
    })
    testProductId = product.id

    // Variant 1: No tax override (inherits from product)
    const var1 = await prisma.productVariant.create({
      data: {
        companyId: testCompanyId,
        productId: BigInt(testProductId),
        variantCode: `VAR-TAX-INH-${Date.now()}`,
        variantName: 'Inherited Tax Variant',
        sku: `SKU-INH-${Date.now()}`,
        taxId: null,
      },
    })
    inheritedVariantId = var1.id

    // Variant 2: Zero-rated tax override
    const var2 = await prisma.productVariant.create({
      data: {
        companyId: testCompanyId,
        productId: BigInt(testProductId),
        variantCode: `VAR-TAX-OVR-${Date.now()}`,
        variantName: 'Zero Tax Variant Override',
        sku: `SKU-OVR-${Date.now()}`,
        taxId: zeroTaxId,
        taxAssignmentMode: 'OVERRIDE',
      },
    })
    overrideVariantId = var2.id
  })

  afterAll(async () => {
    await prisma.productVariant.deleteMany({
      where: { productId: BigInt(testProductId) },
    })
    await prisma.product.deleteMany({
      where: { id: BigInt(testProductId) },
    })
    await prisma.taxRate.deleteMany({
      where: { taxId: { in: [standardTaxId, zeroTaxId] } },
    })
    await prisma.tax.deleteMany({
      where: { id: { in: [standardTaxId, zeroTaxId] } },
    })
    await prisma.productCategory.deleteMany({
      where: { id: testCategoryId },
    })
  })

  it('should resolve product default tax when no variant is specified', async () => {
    const tax = await TaxStorageService.resolveEffectiveTax(testCompanyId, testProductId)
    expect(tax.hasTax).toBe(true)
    expect(tax.taxId).toBe(standardTaxId.toString())
    expect(tax.taxName).toBe('Standard 15% VAT')
    expect(Number(tax.taxRate)).toBe(15)
    expect(tax.isOverride).toBe(false)
  })

  it('should inherit parent product tax when variant does not define a tax override', async () => {
    const tax = await TaxStorageService.resolveEffectiveTax(
      testCompanyId,
      testProductId,
      inheritedVariantId.toString()
    )
    expect(tax.hasTax).toBe(true)
    expect(tax.taxId).toBe(standardTaxId.toString())
    expect(Number(tax.taxRate)).toBe(15)
    expect(tax.isOverride).toBe(false)
  })

  it('should prioritize variant tax override over parent default tax', async () => {
    const tax = await TaxStorageService.resolveEffectiveTax(
      testCompanyId,
      testProductId,
      overrideVariantId.toString()
    )
    expect(tax.hasTax).toBe(true)
    expect(tax.taxId).toBe(zeroTaxId.toString())
    expect(tax.taxName).toBe('Zero-Rated 0% VAT')
    expect(Number(tax.taxRate)).toBe(0)
    expect(tax.isOverride).toBe(true)
  })

  it('should validate storage compliance temperature boundaries correctly', () => {
    // Valid 2 to 8°C cold chain
    expect(() =>
      TaxStorageService.validateStorageCompliance({
        requiresRefrigeration: true,
        minStorageTemp: 2,
        maxStorageTemp: 8,
      })
    ).not.toThrow()

    // Invalid: min > max (e.g. 10 to 5°C)
    expect(() =>
      TaxStorageService.validateStorageCompliance({
        requiresRefrigeration: true,
        minStorageTemp: 10,
        maxStorageTemp: 5,
      })
    ).toThrow(TaxStorageError)

    // Invalid: refrigeration required but temperatures omitted
    expect(() =>
      TaxStorageService.validateStorageCompliance({
        requiresRefrigeration: true,
        minStorageTemp: null,
        maxStorageTemp: null,
      })
    ).toThrow(TaxStorageError)
  })
})
