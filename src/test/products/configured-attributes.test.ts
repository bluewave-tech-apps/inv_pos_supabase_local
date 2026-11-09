import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { VariantsService } from '@/modules/products/services/variants.service'
import { ProductsService } from '@/modules/products/services/products.service'

describe('Product Configured Attributes & UOM Integration', () => {
  let testCompanyId: bigint
  let testCategoryId: bigint
  let testUomId: bigint
  let testUomCategoryId: number
  let createdAttrId: string
  let testProductId: string

  beforeAll(async () => {
    const branch = await prisma.branch.findFirst({
      where: { isActive: true, company: { code: { not: 'TEST-ORG-CO' } } },
    })
    if (!branch) throw new Error('No branch found for test')
    testCompanyId = branch.companyId

    let cat = await prisma.productCategory.findFirst({
      where: { companyId: testCompanyId, deletedAt: null },
    })
    if (!cat) {
      cat = await prisma.productCategory.create({
        data: {
          companyId: testCompanyId,
          code: `CAT-CFG-${Date.now()}`,
          name: 'Configured Attributes Category',
        },
      })
    }
    testCategoryId = cat.id

    const uom = await prisma.unitOfMeasure.findFirst({
      where: { isActive: true },
      include: { category: true },
    })
    if (!uom) throw new Error('No active UOM found')
    testUomId = uom.id
    testUomCategoryId = uom.categoryId
  })

  afterAll(async () => {
    if (testProductId) {
      await prisma.productConfiguredAttributeValue.deleteMany({
        where: { configuredAttribute: { productId: BigInt(testProductId) } },
      })
      await prisma.productConfiguredAttribute.deleteMany({
        where: { productId: BigInt(testProductId) },
      })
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
    }
    if (createdAttrId) {
      await prisma.productConfiguredAttributeValue.deleteMany({
        where: { configuredAttribute: { attributeId: BigInt(createdAttrId) } },
      })
      await prisma.productConfiguredAttribute.deleteMany({
        where: { attributeId: BigInt(createdAttrId) },
      })
      await prisma.productAttributeValue.deleteMany({
        where: { attributeId: BigInt(createdAttrId) },
      })
      await prisma.productAttribute.deleteMany({
        where: { id: BigInt(createdAttrId) },
      })
    }
  })

  it('should create an attribute with UOM Category alignment and values', async () => {
    const code = `WEIGHT-${Date.now()}`
    const attr = await VariantsService.createAttribute(testCompanyId, {
      code,
      name: 'Weight / Package Net',
      displayType: 'BUTTON_GROUP',
      uomCategoryId: Number(testUomCategoryId),
      values: [
        { code: '250G', value: '250 grams', sortOrder: 1 },
        { code: '500G', value: '500 grams', sortOrder: 2 },
        { code: '1KG', value: '1 kilogram', sortOrder: 3 },
      ],
    })

    expect(attr).toBeDefined()
    expect(attr.code).toBe(code)
    expect(attr.uomCategoryId).toBe(Number(testUomCategoryId))
    expect(attr.values).toHaveLength(3)
    createdAttrId = attr.id
  })

  it('should update an attribute including UOM category and value list', async () => {
    const updated = await VariantsService.updateAttribute(testCompanyId, {
      id: createdAttrId,
      name: 'Package Net Weight Updated',
      values: [
        { code: '250G', value: '250 grams', sortOrder: 1 },
        { code: '1KG', value: '1 kilogram', sortOrder: 2 },
        { code: '2KG', value: '2 kilograms', sortOrder: 3 },
      ],
    })

    expect(updated.name).toBe('Package Net Weight Updated')
    expect(updated.values).toHaveLength(3)
    expect(updated.values.some((v) => v.code === '2KG')).toBe(true)
  })

  it('should create a product with configuredAttributes attached atomically', async () => {
    const attr = await prisma.productAttribute.findUnique({
      where: { id: BigInt(createdAttrId) },
      include: { values: true },
    })
    expect(attr).toBeDefined()

    const selectedValueIds = attr!.values.slice(0, 2).map((v) => v.id.toString())

    const product = await ProductsService.createProduct(testCompanyId, null, {
      productCode: `PRD-CFG-${Date.now()}`,
      name: 'Artisan Coffee Beans',
      categoryId: testCategoryId.toString(),
      baseUomId: testUomId.toString(),
      primarySku: `SKU-CFG-${Date.now()}`,
      productType: 'STOCKABLE',
      hasVariants: true,
      configuredAttributes: [
        {
          attributeId: createdAttrId,
          sortOrder: 1,
          attributeValueIds: selectedValueIds,
        },
      ],
    })

    expect(product).toBeDefined()
    testProductId = product.id
    expect(product.configuredAttributes).toHaveLength(1)
    expect(product.configuredAttributes?.[0]?.attributeId).toBe(createdAttrId)
    expect(product.configuredAttributes?.[0]?.values).toHaveLength(2)
  })

  it('should fetch configured attributes using getProductConfiguredAttributes', async () => {
    const configs = await VariantsService.getProductConfiguredAttributes(
      testCompanyId,
      testProductId
    )

    expect(configs).toHaveLength(1)
    expect(configs[0].attributeId).toBe(createdAttrId)
    expect(configs[0].attributeName).toBe('Package Net Weight Updated')
    expect(configs[0].values).toHaveLength(2)
  })

  it('should reconfigure product attributes and sync allowed values', async () => {
    const attr = await prisma.productAttribute.findUnique({
      where: { id: BigInt(createdAttrId) },
      include: { values: true },
    })
    const allValueIds = attr!.values.map((v) => v.id.toString())

    const updatedConfigs = await VariantsService.configureProductAttributes(
      testCompanyId,
      {
        productId: testProductId,
        configuredAttributes: [
          {
            attributeId: createdAttrId,
            sortOrder: 2,
            attributeValueIds: allValueIds,
          },
        ],
      }
    )

    expect(updatedConfigs).toHaveLength(1)
    expect(updatedConfigs[0].sortOrder).toBe(2)
    expect(updatedConfigs[0].values).toHaveLength(3)
  })

  it('should generate matrix preview related to product with configured dimensions', async () => {
    const attr = await prisma.productAttribute.findUnique({
      where: { id: BigInt(createdAttrId) },
      include: { values: true },
    })
    const selectedIds = attr!.values.map((v) => v.id.toString())

    const preview = await VariantsService.generateMatrixPreview(testCompanyId, {
      productId: testProductId,
      selectedAttributeValueIds: selectedIds,
    })

    expect(preview).toHaveLength(3)
    // Product name "Artisan Coffee Beans" should be prefix of variant names
    expect(preview[0].variantName).toContain('Artisan Coffee Beans')
  })
})
