import { describe, it, expect, beforeAll } from 'vitest'
import { prisma } from '@/lib/db/prisma'
import { UnitsService, IncompatibleUnitCategoryError } from '@/modules/units/services/units.service'

describe('Foundation: Units & Measurements (User Story 4)', () => {
  let massCategoryId: number
  let lengthCategoryId: number

  beforeAll(async () => {
    const massCat = await prisma.unitCategory.findUniqueOrThrow({ where: { code: 'MASS' } })
    const lengthCat = await prisma.unitCategory.findUniqueOrThrow({ where: { code: 'LENGTH' } })
    massCategoryId = massCat.id
    lengthCategoryId = lengthCat.id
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
})

