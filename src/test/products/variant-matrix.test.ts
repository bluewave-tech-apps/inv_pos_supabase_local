import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { VariantsService, VariantError } from '@/modules/products/services/variants.service'
import { ProductsService } from '@/modules/products/services/products.service'

describe('Variant Matrix & Attribute Management (User Story 3)', () => {
  let testCompanyId: bigint
  let testCategoryId: bigint
  let testUomId: bigint
  let testProductId: string
  let sizeAttrId: string
  let colorAttrId: string
  let sizeSId: string
  let sizeMId: string
  let colorRedId: string
  let colorBlueId: string

  beforeAll(async () => {
    const branch = await prisma.branch.findFirst({ where: { isActive: true, company: { code: { not: 'TEST-ORG-CO' } } } })
    if (!branch) throw new Error('No branch found for test')
    testCompanyId = branch.companyId

    const cat = await prisma.productCategory.create({
      data: {
        companyId: testCompanyId,
        code: `CAT-VAR-${Date.now()}`,
        name: 'Variant Test Category',
      },
    })
    testCategoryId = cat.id

    const uom = await prisma.unitOfMeasure.findFirst({ where: { isActive: true } })
    if (!uom) throw new Error('No active UOM found')
    testUomId = uom.id

    // Create a product with hasVariants = true
    const product = await ProductsService.createProduct(testCompanyId, null, {
      productCode: `PRD-VAR-${Date.now()}`,
      name: 'Test Apparel Tee',
      categoryId: testCategoryId.toString(),
      baseUomId: testUomId.toString(),
      primarySku: `SKU-TEE-${Date.now()}`,
      productType: 'STOCKABLE',
      hasVariants: true,
    })
    testProductId = product.id
  })

  afterAll(async () => {
    // Cleanup created test records
    await prisma.productVariantAttributeValue.deleteMany({
      where: { variant: { productId: BigInt(testProductId) } },
    })
    await prisma.productSkuHistory.deleteMany({
      where: { productId: BigInt(testProductId) },
    })
    await prisma.productVariant.deleteMany({
      where: { productId: BigInt(testProductId) },
    })
    await prisma.product.deleteMany({
      where: { id: BigInt(testProductId) },
    })
    await prisma.productAttributeValue.deleteMany({
      where: { attribute: { code: { in: [`SIZE-${testCompanyId}`, `COLOR-${testCompanyId}`] } } },
    })
    await prisma.productAttribute.deleteMany({
      where: { companyId: testCompanyId, code: { in: [`SIZE-${testCompanyId}`, `COLOR-${testCompanyId}`] } },
    })
    await prisma.productCategory.deleteMany({
      where: { id: testCategoryId },
    })
  })

  it('should create multi-dimensional attributes with values', async () => {
    const sizeAttr = await VariantsService.createAttribute(testCompanyId, {
      code: `SIZE-${testCompanyId}`,
      name: 'Size',
      displayType: 'BUTTON_GROUP',
      values: [
        { code: 'S', value: 'Small', sortOrder: 1 },
        { code: 'M', value: 'Medium', sortOrder: 2 },
      ],
    })

    expect(sizeAttr.code).toBe(`SIZE-${testCompanyId}`)
    expect(sizeAttr.values).toHaveLength(2)
    sizeAttrId = sizeAttr.id
    sizeSId = sizeAttr.values[0].id
    sizeMId = sizeAttr.values[1].id

    const colorAttr = await VariantsService.createAttribute(testCompanyId, {
      code: `COLOR-${testCompanyId}`,
      name: 'Color',
      displayType: 'COLOR_SWATCH',
      values: [
        { code: 'RED', value: 'Crimson Red', colorHex: '#FF0000', sortOrder: 1 },
        { code: 'BLU', value: 'Navy Blue', colorHex: '#0000FF', sortOrder: 2 },
      ],
    })

    expect(colorAttr.code).toBe(`COLOR-${testCompanyId}`)
    expect(colorAttr.values).toHaveLength(2)
    colorAttrId = colorAttr.id
    colorRedId = colorAttr.values[0].id
    colorBlueId = colorAttr.values[1].id
  })

  it('should generate Cartesian product permutation preview (2 sizes x 2 colors = 4 variants)', async () => {
    const preview = await VariantsService.generateMatrixPreview(testCompanyId, {
      productId: testProductId,
      selectedAttributeValueIds: [sizeSId, sizeMId, colorRedId, colorBlueId],
    })

    expect(preview).toHaveLength(4)

    // Verify combination codes and names contain both attributes
    const codes = preview.map((p) => p.variantCode)
    expect(codes.some((c) => c.includes('S') && c.includes('RED'))).toBe(true)
    expect(codes.some((c) => c.includes('S') && c.includes('BLU'))).toBe(true)
    expect(codes.some((c) => c.includes('M') && c.includes('RED'))).toBe(true)
    expect(codes.some((c) => c.includes('M') && c.includes('BLU'))).toBe(true)
  })

  it('should bulk persist variant combinations with SKU history tracking', async () => {
    const preview = await VariantsService.generateMatrixPreview(testCompanyId, {
      productId: testProductId,
      selectedAttributeValueIds: [sizeSId, colorRedId], // generate only S-RED
    })

    expect(preview).toHaveLength(1)

    const created = await VariantsService.bulkCreateVariants(testCompanyId, {
      productId: testProductId,
      variants: [
        {
          variantCode: preview[0].variantCode,
          variantName: preview[0].variantName,
          sku: preview[0].suggestedSku,
          attributeValueIds: preview[0].attributeValueIds,
        },
      ],
    })

    expect(created).toHaveLength(1)
    expect(created[0].variantCode).toBe(preview[0].variantCode)
    expect(created[0].attributeValues).toHaveLength(2)

    // Verify SKU history was created
    const skuHistory = await prisma.productSkuHistory.findFirst({
      where: {
        companyId: testCompanyId,
        productId: BigInt(testProductId),
        variantId: BigInt(created[0].id),
        sku: preview[0].suggestedSku,
      },
    })
    expect(skuHistory).not.toBeNull()
    expect(skuHistory?.isCurrent).toBe(true)
  })

  it('should omit already existing combinations from future matrix preview', async () => {
    const preview = await VariantsService.generateMatrixPreview(testCompanyId, {
      productId: testProductId,
      selectedAttributeValueIds: [sizeSId, sizeMId, colorRedId, colorBlueId],
    })

    // S-RED was already created, so only 3 should remain
    expect(preview).toHaveLength(3)
    const codes = preview.map((p) => p.variantCode)
    expect(codes.some((c) => c.includes('S') && c.includes('RED'))).toBe(false)
    expect(codes.some((c) => c.includes('M') && c.includes('RED'))).toBe(true)
  })

  it('should prevent collision when creating variant with an existing SKU', async () => {
    const existingVariants = await VariantsService.getProductVariants(testCompanyId, testProductId)
    const existingSku = existingVariants[0].sku

    await expect(
      VariantsService.bulkCreateVariants(testCompanyId, {
        productId: testProductId,
        variants: [
          {
            variantCode: `VAR-COLLISION-${Date.now()}`,
            variantName: 'Collision Variant',
            sku: existingSku, // Reusing existing SKU!
            attributeValueIds: [sizeMId],
          },
        ],
      })
    ).rejects.toThrow(VariantError)
  })

  it('should toggle variant active and inactive status', async () => {
    const variants = await VariantsService.getProductVariants(testCompanyId, testProductId)
    const target = variants[0]

    const deactivated = await VariantsService.toggleVariantStatus(
      testCompanyId,
      target.id,
      false
    )
    expect(deactivated.isActive).toBe(false)

    const reactivated = await VariantsService.toggleVariantStatus(
      testCompanyId,
      target.id,
      true
    )
    expect(reactivated.isActive).toBe(true)
  })
})
