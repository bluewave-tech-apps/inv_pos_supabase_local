import { prisma } from '@/lib/db/prisma'
import {
  CreateUnitCategoryInput,
  CreateUnitOfMeasureInput,
  ConvertQuantityInput,
  ConvertQuantityByCodeInput,
} from '../schemas/units.schema'
import { convertUnitQuantity as calculateConversion, toDecimal, formatDecimal } from '@/lib/math/decimal'
import { UnitConversionResult } from '../types/units.types'

export class IncompatibleUnitCategoryError extends Error {
  constructor(sourceCat: number | string, targetCat: number | string) {
    super(`Cannot convert units across incompatible categories (Category ${sourceCat} to Category ${targetCat})`)
    this.name = 'IncompatibleUnitCategoryError'
  }
}

export class UnitsService {
  /**
   * Create measurement category
   */
  static async createCategory(input: CreateUnitCategoryInput) {
    return prisma.unitCategory.create({
      data: input,
    })
  }

  /**
   * List unit categories with optional units
   */
  static async listCategories(includeUnits: boolean = true) {
    return prisma.unitCategory.findMany({
      where: { isActive: true },
      include: {
        units: includeUnits
          ? {
              where: { isActive: true },
              orderBy: [{ isBaseUnit: 'desc' }, { code: 'asc' }],
            }
          : false,
      },
      orderBy: { name: 'asc' },
    })
  }

  /**
   * Create Unit of Measure with base unit validation
   */
  static async createUnit(input: CreateUnitOfMeasureInput) {
    const factorNum = Number(input.factorToBase)
    if (factorNum <= 0) {
      throw new Error('Factor to base must be strictly positive')
    }

    if (input.isBaseUnit && factorNum !== 1.0) {
      throw new Error('Base unit factor to base must equal exactly 1.0')
    }

    return prisma.unitOfMeasure.create({
      data: {
        categoryId: input.categoryId,
        code: input.code,
        name: input.name,
        symbol: input.symbol,
        isBaseUnit: input.isBaseUnit,
        factorToBase: input.factorToBase,
        decimalPlaces: input.decimalPlaces,
        isActive: input.isActive,
      },
    })
  }

  /**
   * Convert quantity between compatible units by Unit IDs
   */
  static async convertQuantity(input: ConvertQuantityInput): Promise<UnitConversionResult> {
    const [source, target] = await Promise.all([
      prisma.unitOfMeasure.findUnique({ where: { id: input.sourceUnitId } }),
      prisma.unitOfMeasure.findUnique({ where: { id: input.targetUnitId } }),
    ])

    if (!source || !source.isActive) {
      throw new Error(`Source unit ID ${input.sourceUnitId} not found or inactive`)
    }
    if (!target || !target.isActive) {
      throw new Error(`Target unit ID ${input.targetUnitId} not found or inactive`)
    }

    if (source.categoryId !== target.categoryId) {
      throw new IncompatibleUnitCategoryError(source.categoryId, target.categoryId)
    }

    const converted = calculateConversion(
      input.quantity,
      source.factorToBase.toString(),
      target.factorToBase.toString()
    )

    return {
      sourceUnit: {
        id: source.id.toString(),
        code: source.code,
        factorToBase: source.factorToBase.toString(),
      },
      targetUnit: {
        id: target.id.toString(),
        code: target.code,
        factorToBase: target.factorToBase.toString(),
      },
      originalQuantity: toDecimal(input.quantity).toString(),
      convertedQuantity: formatDecimal(converted, target.decimalPlaces),
      categoryId: source.categoryId,
    }
  }

  /**
   * Convert quantity between compatible units by Unit Codes
   */
  static async convertQuantityByCode(input: ConvertQuantityByCodeInput): Promise<UnitConversionResult> {
    const [source, target] = await Promise.all([
      prisma.unitOfMeasure.findUnique({ where: { code: input.sourceCode } }),
      prisma.unitOfMeasure.findUnique({ where: { code: input.targetCode } }),
    ])

    if (!source || !source.isActive) {
      throw new Error(`Source unit code ${input.sourceCode} not found or inactive`)
    }
    if (!target || !target.isActive) {
      throw new Error(`Target unit code ${input.targetCode} not found or inactive`)
    }

    if (source.categoryId !== target.categoryId) {
      throw new IncompatibleUnitCategoryError(source.code, target.code)
    }

    const converted = calculateConversion(
      input.quantity,
      source.factorToBase.toString(),
      target.factorToBase.toString()
    )

    return {
      sourceUnit: {
        id: source.id.toString(),
        code: source.code,
        factorToBase: source.factorToBase.toString(),
      },
      targetUnit: {
        id: target.id.toString(),
        code: target.code,
        factorToBase: target.factorToBase.toString(),
      },
      originalQuantity: toDecimal(input.quantity).toString(),
      convertedQuantity: formatDecimal(converted, target.decimalPlaces),
      categoryId: source.categoryId,
    }
  }

  /**
   * List all Units of Measure with category info
   */
  static async listUnits(categoryId?: number) {
    const units = await prisma.unitOfMeasure.findMany({
      where: categoryId ? { categoryId } : undefined,
      include: { category: true },
      orderBy: { code: 'asc' },
    })
    return units.map((u) => ({
      id: u.id.toString(),
      categoryId: u.categoryId,
      categoryName: u.category?.name ?? 'Category',
      code: u.code,
      name: u.name,
      symbol: u.symbol,
      isBaseUnit: u.isBaseUnit,
      factorToBase: u.factorToBase.toString(),
      decimalPlaces: u.decimalPlaces,
      isActive: u.isActive,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
    }))
  }
}

