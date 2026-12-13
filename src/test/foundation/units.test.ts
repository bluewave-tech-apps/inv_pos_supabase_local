import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { UnitsService, IncompatibleUnitCategoryError } from '@/modules/units/services/units.service'

describe('Foundation: Units & Measurements (User Story 4)', () => {
  let massCategoryId: number
  let lengthCategoryId: number
  const createdUnitIds: bigint[] = []
  let createdConversionId: bigint | null = null
  let createdTempProductId: bigint | null = null
  let createdTempCategoryId: bigint | null = null
  let createdTempCompanyId: bigint | null = null

  beforeAll(async () => {
    const massCat = await prisma.unitCategory.findUniqueOrThrow({ where: { code: 'MASS' } })
    const lengthCat = await prisma.unitCategory.findUniqueOrThrow({ where: { code: 'LENGTH' } })
    massCategoryId = massCat.id
    lengthCategoryId = lengthCat.id
  })

  afterAll(async () => {
    if (createdConversionId) {
      await prisma.productUnitConversion.deleteMany({ where: { id: createdConversionId } })
    }
    if (createdTempProductId) {
      await prisma.product.deleteMany({ where: { id: createdTempProductId } })
    }
    if (createdTempCategoryId) {
      await prisma.productCategory.deleteMany({ where: { id: createdTempCategoryId } })
    }
    if (createdUnitIds.length > 0) {
      await prisma.unitOfMeasure.deleteMany({ where: { id: { in: createdUnitIds } } })
    }
    if (createdTempCompanyId) {
      await prisma.company.deleteMany({ where: { id: createdTempCompanyId } })
    }
  })

  it('should list seeded categories and their base units', async () => {
    const categories = await UnitsService.listCategories()
    expect(categories.length).toBeGreaterThanOrEqual(6)

    const mass = categories.find((c) => c.code === 'MASS')
    expect(mass).toBeDefined()
    const baseUnit = mass?.units.find((u) => u.isBaseUnit)
    expect(baseUnit?.code).toBe('KG')
    expect(Number(baseUnit?.factorToBase)).toBe(1.0)
  })

  it('should enforce exactly one base unit per category via partial unique index', async () => {
    // Attempt to create a second base unit in MASS category
    await expect(
      UnitsService.createUnit({
        categoryId: massCategoryId,
        code: 'SECOND_BASE_KG',
        name: 'Second Base Kilogram',
        isBaseUnit: true,
        factorToBase: '1.0',
        decimalPlaces: 3,
        isActive: true,
      })
    ).rejects.toThrow()
  })

  it('should reject base unit creation if factor to base is not 1.0', async () => {
    await expect(
      UnitsService.createUnit({
        categoryId: massCategoryId,
        code: 'BAD_BASE',
        name: 'Bad Base Unit',
        isBaseUnit: true,
        factorToBase: '10.0', // Invalid: base unit must be 1.0
        decimalPlaces: 2,
        isActive: true,
      })
    ).rejects.toThrow(/Base unit factor to base must equal exactly 1.0/)
  })

  it('should convert 5 Metric Tons into Grams exactly without rounding drift', async () => {
    // 1 TON = 1000 KG, 1 G = 0.001 KG -> 5 TON = 5,000,000 G
    const result = await UnitsService.convertQuantityByCode({
      sourceCode: 'TON',
      targetCode: 'G',
      quantity: '5.0',
    })

    expect(result.originalQuantity).toBe('5')
    expect(result.convertedQuantity).toBe('5000000.000')
  })

  it('should convert fractional quantities accurately (2.5 KG to Grams)', async () => {
    const result = await UnitsService.convertQuantityByCode({
      sourceCode: 'KG',
      targetCode: 'G',
      quantity: '2.5',
    })

    expect(result.convertedQuantity).toBe('2500.000')
  })

  it('should convert 1500 Milliliters into Liters (1.500 L)', async () => {
    const result = await UnitsService.convertQuantityByCode({
      sourceCode: 'ML',
      targetCode: 'L',
      quantity: '1500',
    })

    expect(result.convertedQuantity).toBe('1.500')
  })

  it('should reject conversion between incompatible unit categories (MASS vs LENGTH)', async () => {
    await expect(
      UnitsService.convertQuantityByCode({
        sourceCode: 'KG', // MASS
        targetCode: 'M', // LENGTH
        quantity: '10',
      })
    ).rejects.toThrow(IncompatibleUnitCategoryError)
  })

  it('should return unit details and live usage breakdown via getUnitById', async () => {
    const kg = await prisma.unitOfMeasure.findUniqueOrThrow({ where: { code: 'KG' } })
    const detail = await UnitsService.getUnitById(kg.id)

    expect(detail.id).toBe(kg.id.toString())
    expect(detail.code).toBe('KG')
    expect(detail.categoryCode).toBe('MASS')
    expect(detail.usage.unitId).toBe(kg.id.toString())
    expect(Array.isArray(detail.usage.categories)).toBe(true)
  })

  it('should allow full edit on an unused unit while enforcing duplicate code and single base unit', async () => {
    const uniqueSuffix = Date.now().toString().slice(-6)
    const created = await UnitsService.createUnit({
      categoryId: massCategoryId,
      code: `TST_${uniqueSuffix}`,
      name: 'Temp Mass Unit',
      symbol: 'tmu',
      isBaseUnit: false,
      factorToBase: '2.5',
      decimalPlaces: 2,
      isActive: true,
    })
    createdUnitIds.push(created.id)

    // Reject duplicate code ('KG')
    await expect(
      UnitsService.updateUnit({
        unitId: created.id,
        categoryId: massCategoryId,
        code: 'KG',
        name: 'Temp Mass Unit',
        symbol: 'tmu',
        isBaseUnit: false,
        factorToBase: '2.5',
        decimalPlaces: 2,
        isActive: true,
      })
    ).rejects.toThrow(/already exists/i)

    // Reject promoting to second base unit in MASS
    await expect(
      UnitsService.updateUnit({
        unitId: created.id,
        categoryId: massCategoryId,
        code: `TST_${uniqueSuffix}`,
        name: 'Temp Mass Unit',
        symbol: 'tmu',
        isBaseUnit: true,
        factorToBase: '1.0',
        decimalPlaces: 2,
        isActive: true,
      })
    ).rejects.toThrow(/Only one base unit is allowed/i)

    // Valid full update on unused unit (including code, category, factor, name, symbol, precision, active)
    const { after } = await UnitsService.updateUnit({
      unitId: created.id,
      categoryId: lengthCategoryId,
      code: `TSTL_${uniqueSuffix}`,
      name: 'Updated Length Unit',
      symbol: 'ulu',
      isBaseUnit: false,
      factorToBase: '12.5',
      decimalPlaces: 4,
      isActive: false,
    })

    expect(after.categoryId).toBe(lengthCategoryId)
    expect(after.code).toBe(`TSTL_${uniqueSuffix}`)
    expect(after.name).toBe('Updated Length Unit')
    expect(after.symbol).toBe('ulu')
    expect(Number(after.factorToBase)).toBe(12.5)
    expect(after.decimalPlaces).toBe(4)
    expect(after.isActive).toBe(false)
  })

  it('should lock structural fields when a unit is referenced while allowing metadata edits', async () => {
    const uniqueSuffix = `${Date.now().toString().slice(-6)}U`
    const kg = await prisma.unitOfMeasure.findUniqueOrThrow({ where: { code: 'KG' } })
    const referencedUnit = await UnitsService.createUnit({
      categoryId: massCategoryId,
      code: `REF_${uniqueSuffix}`,
      name: 'Referenced Unit',
      symbol: 'rfu',
      isBaseUnit: false,
      factorToBase: '5.0',
      decimalPlaces: 2,
      isActive: true,
    })
    createdUnitIds.push(referencedUnit.id)

    let product = await prisma.product.findFirst({ select: { id: true, companyId: true } })
    if (!product) {
      let company = await prisma.company.findFirst({ select: { id: true } })
      if (!company) {
        const country = await prisma.country.findFirstOrThrow()
        const currency = await prisma.currency.findFirstOrThrow()
        const createdCompany = await prisma.company.create({
          data: {
            code: `CO_UOM_${uniqueSuffix}`,
            legalName: 'UOM Test Company',
            countryId: country.id,
            defaultCurrencyId: currency.id,
            isActive: true,
          },
        })
        createdTempCompanyId = createdCompany.id
        company = createdCompany
      }

      let prodCategory = await prisma.productCategory.findFirst({
        where: { companyId: company.id },
        select: { id: true },
      })
      if (!prodCategory) {
        const createdCat = await prisma.productCategory.create({
          data: {
            companyId: company.id,
            code: `CAT_${uniqueSuffix}`,
            name: 'UOM Test Category',
            isActive: true,
          },
        })
        createdTempCategoryId = createdCat.id
        prodCategory = createdCat
      }

      const createdProd = await prisma.product.create({
        data: {
          companyId: company.id,
          productCode: `PRD_${uniqueSuffix}`,
          name: 'UOM Lock Test Product',
          categoryId: prodCategory.id,
          baseUomId: kg.id,
          primarySku: `SKU_${uniqueSuffix}`,
        },
        select: { id: true, companyId: true },
      })
      createdTempProductId = createdProd.id
      product = createdProd
    }

    const conversion = await prisma.productUnitConversion.create({
      data: {
        companyId: product.companyId,
        productId: product.id,
        fromUomId: referencedUnit.id,
        toUomId: kg.id,
        conversionFactor: '5.0',
        isActive: true,
      },
    })
    createdConversionId = conversion.id

    const detail = await UnitsService.getUnitById(referencedUnit.id)
    expect(detail.usage.isUsed).toBe(true)
    expect(detail.usage.totalReferences).toBeGreaterThanOrEqual(1)

    // Reject changing structural fields (code, factor, category, isBaseUnit)
    await expect(
      UnitsService.updateUnit({
        unitId: referencedUnit.id,
        categoryId: massCategoryId,
        code: `NEW_${uniqueSuffix}`,
        name: 'Referenced Unit',
        symbol: 'rfu',
        isBaseUnit: false,
        factorToBase: '5.0',
        decimalPlaces: 2,
        isActive: true,
      })
    ).rejects.toThrow(/UOM_STRUCTURAL_LOCKED/)

    await expect(
      UnitsService.updateUnit({
        unitId: referencedUnit.id,
        categoryId: massCategoryId,
        code: `REF_${uniqueSuffix}`,
        name: 'Referenced Unit',
        symbol: 'rfu',
        isBaseUnit: false,
        factorToBase: '10.0',
        decimalPlaces: 2,
        isActive: true,
      })
    ).rejects.toThrow(/UOM_STRUCTURAL_LOCKED/)

    // Allow changing metadata (name, symbol, decimalPlaces, isActive)
    const { after } = await UnitsService.updateUnit({
      unitId: referencedUnit.id,
      categoryId: massCategoryId,
      code: `REF_${uniqueSuffix}`,
      name: 'Referenced Unit Renamed',
      symbol: 'rfu2',
      isBaseUnit: false,
      factorToBase: '5.0',
      decimalPlaces: 3,
      isActive: true,
    })
    expect(after.name).toBe('Referenced Unit Renamed')
    expect(after.symbol).toBe('rfu2')
    expect(after.decimalPlaces).toBe(3)
  })
})

