import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import {
  UnitConversionsService,
  UnitConversionError,
} from '@/modules/products/services/unit-conversions.service'
import { ProductsService } from '@/modules/products/services/products.service'

describe('Packaging Unit Conversions & Decimal Precision (User Story 5)', () => {
  let testCompanyId: bigint
  let testCategoryId: bigint
  let basePieceUomId: bigint
  let packUomId: bigint
  let cartonUomId: bigint
  let testProductId: string

  beforeAll(async () => {
    const branch = await prisma.branch.findFirst({ where: { isActive: true, company: { code: { not: 'TEST-ORG-CO' } } } })
    if (!branch) throw new Error('No branch found for test')
    testCompanyId = branch.companyId

    const cat = await prisma.productCategory.create({
      data: {
        companyId: testCompanyId,
        code: `CAT-UOM-${Date.now()}`,
        name: 'UOM Test Category',
      },
    })
    testCategoryId = cat.id

    let unitCat = await prisma.unitCategory.findFirst()
    if (!unitCat) {
      unitCat = await prisma.unitCategory.create({
        data: { code: 'COUNT', name: 'Units / Count' },
      })
    }

    const existingUoms = await prisma.unitOfMeasure.findMany({
      where: { isActive: true },
      take: 3,
    })

    if (existingUoms.length >= 3) {
      basePieceUomId = existingUoms[0].id
      packUomId = existingUoms[1].id
      cartonUomId = existingUoms[2].id
    } else {
      let piece = await prisma.unitOfMeasure.findFirst({ where: { code: 'PCS' } })
      if (!piece) {
        piece = await prisma.unitOfMeasure.create({
          data: {
            categoryId: unitCat.id,
            code: 'PCS',
            name: 'Piece',
            factorToBase: 1,
            isBaseUnit: true,
          },
        })
      }
      basePieceUomId = piece.id

      let pack = await prisma.unitOfMeasure.findFirst({ where: { code: 'PACK' } })
      if (!pack) {
        pack = await prisma.unitOfMeasure.create({
          data: {
            categoryId: unitCat.id,
            code: 'PACK',
            name: 'Pack of 6',
            factorToBase: 6,
          },
        })
      }
      packUomId = pack.id

      let carton = await prisma.unitOfMeasure.findFirst({ where: { code: 'CTN' } })
      if (!carton) {
        carton = await prisma.unitOfMeasure.create({
          data: {
            categoryId: unitCat.id,
            code: 'CTN',
            name: 'Carton of 24',
            factorToBase: 24,
          },
        })
      }
      cartonUomId = carton.id
    }

    // Create test product with base UOM = Piece
    const product = await ProductsService.createProduct(testCompanyId, null, {
      productCode: `PRD-UOM-${Date.now()}`,
      name: 'Packaging Conversion Item',
      categoryId: testCategoryId.toString(),
      baseUomId: basePieceUomId.toString(),
      primarySku: `SKU-UOM-${Date.now()}`,
      productType: 'STOCKABLE',
      hasVariants: false,
    })
    testProductId = product.id
  })

  afterAll(async () => {
    if (testProductId) {
      await prisma.productUnitConversion.deleteMany({
        where: { productId: BigInt(testProductId) },
      })
      await prisma.product.deleteMany({
        where: { id: BigInt(testProductId) },
      })
    }
    if (testCategoryId) {
      await prisma.productCategory.deleteMany({
        where: { id: testCategoryId },
      })
    }
  })

  it('should add packaging unit conversion with high-precision factor', async () => {
    // 1 Carton = 24 Pieces
    const conversion = await UnitConversionsService.addUnitConversion(testCompanyId, {
      productId: testProductId,
      fromUomId: cartonUomId.toString(),
      toUomId: basePieceUomId.toString(),
      conversionFactor: '24.000000000000',
    })

    expect(conversion.fromUomId).toBe(cartonUomId.toString())
    expect(conversion.toUomId).toBe(basePieceUomId.toString())
    expect(Number(conversion.conversionFactor)).toBe(24)

    // Also add Pack = 6 Pieces
    await UnitConversionsService.addUnitConversion(testCompanyId, {
      productId: testProductId,
      fromUomId: packUomId.toString(),
      toUomId: basePieceUomId.toString(),
      conversionFactor: '6.000000000000',
    })

    const list = await UnitConversionsService.getUnitConversions(testCompanyId, testProductId)
    expect(list).toHaveLength(2)
  })

  it('should accurately calculate base quantity from packaging units with zero rounding drift', async () => {
    // 10 Cartons * 24 = 240 Pieces
    const result = await UnitConversionsService.calculateBaseQuantity(testCompanyId, {
      productId: testProductId,
      fromUomId: cartonUomId.toString(),
      quantity: '10.000000000000',
    })

    expect(result.baseQuantity).toBe('240.000000000000')
    expect(result.baseUomId).toBe(basePieceUomId.toString())
  })

  it('should preserve fractional high-precision decimal calculations (Decimal 24,12)', async () => {
    // Suppose 1 Case = 3.333333333333 units
    const customFactor = '3.333333333333'
    await UnitConversionsService.addUnitConversion(testCompanyId, {
      productId: testProductId,
      fromUomId: packUomId.toString(),
      toUomId: basePieceUomId.toString(),
      conversionFactor: customFactor,
    })

    const result = await UnitConversionsService.calculateBaseQuantity(testCompanyId, {
      productId: testProductId,
      fromUomId: packUomId.toString(),
      quantity: '3.000000000000',
    })

    // 3 * 3.333333333333 = 9.999999999999
    expect(result.baseQuantity).toBe('9.999999999999')
  })

  it('should reject non-positive conversion factor or identical from/to units', async () => {
    // Zero factor
    await expect(
      UnitConversionsService.addUnitConversion(testCompanyId, {
        productId: testProductId,
        fromUomId: cartonUomId.toString(),
        toUomId: basePieceUomId.toString(),
        conversionFactor: '0',
      })
    ).rejects.toThrow(UnitConversionError)

    // Identical UOMs
    await expect(
      UnitConversionsService.addUnitConversion(testCompanyId, {
        productId: testProductId,
        fromUomId: basePieceUomId.toString(),
        toUomId: basePieceUomId.toString(),
        conversionFactor: '1.0',
      })
    ).rejects.toThrow(UnitConversionError)
  })

  it('should return raw quantity when requesting conversion for base UOM directly', async () => {
    const result = await UnitConversionsService.calculateBaseQuantity(testCompanyId, {
      productId: testProductId,
      fromUomId: basePieceUomId.toString(),
      quantity: '42.500000000000',
    })

    expect(result.baseQuantity).toBe('42.500000000000')
  })
})
