import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { SkuGovernanceService, SkuCollisionError } from '@/modules/products/services/sku-governance.service'
import { BarcodesService, BarcodeCollisionError } from '@/modules/products/services/barcodes.service'
import { ProductsService } from '@/modules/products/services/products.service'

describe('SKU Governance & Multi-Barcode Resolution (User Story 4)', () => {
  let testCompanyId: bigint
  let testCategoryId: bigint
  let testUomId: bigint
  let testProductId: string
  let initialSku: string

  beforeAll(async () => {
    const branch = await prisma.branch.findFirst({ where: { isActive: true, company: { code: { not: 'TEST-ORG-CO' } } } })
    if (!branch) throw new Error('No branch found for test')
    testCompanyId = branch.companyId

    const cat = await prisma.productCategory.create({
      data: {
        companyId: testCompanyId,
        code: `CAT-SKU-${Date.now()}`,
        name: 'SKU Test Category',
      },
    })
    testCategoryId = cat.id

    const uom = await prisma.unitOfMeasure.findFirst({ where: { isActive: true } })
    if (!uom) throw new Error('No active UOM found')
    testUomId = uom.id

    initialSku = `SKU-ORIG-${Date.now()}`
    const product = await ProductsService.createProduct(testCompanyId, null, {
      productCode: `PRD-SKU-${Date.now()}`,
      name: 'SKU Governance Test Item',
      categoryId: testCategoryId.toString(),
      baseUomId: testUomId.toString(),
      primarySku: initialSku,
      productType: 'STOCKABLE',
      hasVariants: false,
    })
    testProductId = product.id
  })

  afterAll(async () => {
    await prisma.productBarcode.deleteMany({
      where: { productId: BigInt(testProductId) },
    })
    await prisma.productSkuHistory.deleteMany({
      where: { productId: BigInt(testProductId) },
    })
    await prisma.product.deleteMany({
      where: { id: BigInt(testProductId) },
    })
    await prisma.productCategory.deleteMany({
      where: { id: testCategoryId },
    })
  })

  it('should change product primary SKU and record immutable audit history', async () => {
    const newSku = `SKU-REV2-${Date.now()}`
    const changeResult = await SkuGovernanceService.changeSku(testCompanyId, null, {
      productId: testProductId,
      newSku,
      changeReason: 'Updated packaging SKU to conform with GS1 barcode standards',
    })

    expect(changeResult.success).toBe(true)
    expect(changeResult.newSku).toBe(newSku)

    // Verify history ledger
    const history = await SkuGovernanceService.getSkuHistory(testCompanyId, testProductId)
    expect(history.length).toBeGreaterThanOrEqual(2)

    const currentRecord = history.find((h) => h.isCurrent)
    expect(currentRecord?.sku).toBe(newSku)
    expect(currentRecord?.changeReason).toContain('GS1 barcode standards')

    const retiredRecord = history.find((h) => !h.isCurrent)
    expect(retiredRecord?.sku).toBe(initialSku)
    expect(retiredRecord?.effectiveTo).not.toBeNull()
  })

  it('should prevent reissuing retired SKUs (Zero SKU Reuse across company lifecycle)', async () => {
    // Attempt to change product SKU back to initial retired SKU
    await expect(
      SkuGovernanceService.changeSku(testCompanyId, null, {
        productId: testProductId,
        newSku: initialSku,
        changeReason: 'Attempting to revert back to retired SKU',
      })
    ).rejects.toThrow(SkuCollisionError)
  })

  it('should manage multiple barcodes with primary tag and promote on deletion', async () => {
    const ean13Code = `8901234${Date.now().toString().slice(-6)}`
    const upcCode = `0123456${Date.now().toString().slice(-5)}`

    // Add first barcode - should automatically be primary
    const barcode1 = await BarcodesService.addBarcode(testCompanyId, {
      productId: testProductId,
      barcode: ean13Code,
      barcodeType: 'EAN13',
      isPrimary: false,
    })
    expect(barcode1.isPrimary).toBe(true)

    // Add second barcode and explicitly request primary
    const barcode2 = await BarcodesService.addBarcode(testCompanyId, {
      productId: testProductId,
      barcode: upcCode,
      barcodeType: 'UPC_A',
      isPrimary: true,
    })
    expect(barcode2.isPrimary).toBe(true)

    // Check list: barcode2 is primary, barcode1 is no longer primary
    const list = await BarcodesService.getProductBarcodes(testCompanyId, testProductId)
    const b1 = list.find((b) => b.id === barcode1.id)
    const b2 = list.find((b) => b.id === barcode2.id)
    expect(b2?.isPrimary).toBe(true)
    expect(b1?.isPrimary).toBe(false)

    // Delete primary barcode2: barcode1 should be promoted to primary
    await BarcodesService.removeBarcode(testCompanyId, barcode2.id)
    const updatedList = await BarcodesService.getProductBarcodes(testCompanyId, testProductId)
    expect(updatedList).toHaveLength(1)
    expect(updatedList[0].id).toBe(barcode1.id)
    expect(updatedList[0].isPrimary).toBe(true)
  })

  it('should prevent registering duplicate barcode within company', async () => {
    const existingBarcodes = await BarcodesService.getProductBarcodes(testCompanyId, testProductId)
    const existingCode = existingBarcodes[0].barcode

    await expect(
      BarcodesService.addBarcode(testCompanyId, {
        productId: testProductId,
        barcode: existingCode,
        barcodeType: 'EAN13',
      })
    ).rejects.toThrow(BarcodeCollisionError)
  })

  it('should resolve barcode in under 200ms with product and UOM metadata', async () => {
    const existingBarcodes = await BarcodesService.getProductBarcodes(testCompanyId, testProductId)
    const existingCode = existingBarcodes[0].barcode

    // Warm up resolution query / connection
    await BarcodesService.resolveBarcode(testCompanyId, existingCode)
    const startTime = performance.now()
    const resolution = await BarcodesService.resolveBarcode(testCompanyId, existingCode)
    const elapsed = performance.now() - startTime

    expect(resolution.matched).toBe(true)
    expect(resolution.productId).toBe(testProductId)
    expect(resolution.barcode).toBe(existingCode)
    expect(elapsed).toBeLessThan(200) // Performance requirement: < 200ms
  })
})
