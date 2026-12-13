import { prisma } from '@/lib/db/prisma'
import {
  CreateUnitCategoryInput,
  CreateUnitOfMeasureInput,
  UpdateUnitOfMeasureInput,
  ConvertQuantityInput,
  ConvertQuantityByCodeInput,
} from '../schemas/units.schema'
import { convertUnitQuantity as calculateConversion, toDecimal, formatDecimal } from '@/lib/math/decimal'
import type {
  UnitConversionResult,
  UnitOfMeasureDetailDTO,
  UnitUsageBreakdown,
  UnitUsageCategory,
  UnitUsageCategoryKey,
  UnitUsageItem,
} from '../types/units.types'

function buildUsageCategory(key: UnitUsageCategoryKey, items: UnitUsageItem[]): UnitUsageCategory {
  const nonZeroItems = items.filter((item) => item.count > 0)
  return {
    key,
    total: nonZeroItems.reduce((sum, item) => sum + item.count, 0),
    items: nonZeroItems,
  }
}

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

  /**
   * Compute live ERP reference counts for a Unit of Measure across all referencing models
   */
  static async getUnitUsage(unitId: bigint): Promise<UnitUsageBreakdown> {
    const unit = await prisma.unitOfMeasure.findUnique({
      where: { id: unitId },
      select: {
        _count: {
          select: {
            products: true,
            productVariants: true,
            productBarcodes: true,
            conversionsFrom: true,
            conversionsTo: true,
            inventoryItems: true,
            supplierProducts: true,
            supplierPricing: true,
            purchaseOrderLines: true,
            purchaseReceiptLines: true,
            salesInvoiceLines: true,
            transferItems: true,
            priceListItems: true,
            posSuspendedCartLines: true,
            salesOrderLines: true,
            salesFulfillmentLines: true,
            refundItems: true,
            fulfillmentLines: true,
            fulfillmentLineBaseItems: true,
            packageItems: true,
            shipmentItems: true,
            customerPricingRules: true,
            minimumSellingPrices: true,
          },
        },
      },
    })

    if (!unit) {
      throw new Error(`Unit of measure ID ${unitId} not found`)
    }

    const c = unit._count
    const categories = [
      buildUsageCategory('catalog_products', [
        { key: 'products', count: c.products },
        { key: 'productVariants', count: c.productVariants },
        { key: 'productBarcodes', count: c.productBarcodes },
        { key: 'unitConversions', count: c.conversionsFrom + c.conversionsTo },
      ]),
      buildUsageCategory('inventory_transfers', [
        { key: 'inventoryItems', count: c.inventoryItems },
        { key: 'transferItems', count: c.transferItems },
      ]),
      buildUsageCategory('purchasing', [
        { key: 'supplierProducts', count: c.supplierProducts },
        { key: 'supplierPricing', count: c.supplierPricing },
        { key: 'purchaseOrderLines', count: c.purchaseOrderLines },
        { key: 'purchaseReceiptLines', count: c.purchaseReceiptLines },
      ]),
      buildUsageCategory('sales_pricing', [
        { key: 'priceListItems', count: c.priceListItems },
        { key: 'customerPricingRules', count: c.customerPricingRules },
        { key: 'minimumSellingPrices', count: c.minimumSellingPrices },
        { key: 'posSuspendedCartLines', count: c.posSuspendedCartLines },
        { key: 'salesOrderLines', count: c.salesOrderLines },
        { key: 'salesInvoiceLines', count: c.salesInvoiceLines },
      ]),
      buildUsageCategory('fulfillment_returns', [
        { key: 'salesFulfillmentLines', count: c.salesFulfillmentLines },
        { key: 'fulfillmentLines', count: c.fulfillmentLines + c.fulfillmentLineBaseItems },
        { key: 'packageItems', count: c.packageItems },
        { key: 'shipmentItems', count: c.shipmentItems },
        { key: 'refundItems', count: c.refundItems },
      ]),
    ].filter((cat) => cat.total > 0)

    const totalReferences = categories.reduce((sum, cat) => sum + cat.total, 0)

    return {
      unitId: unitId.toString(),
      isUsed: totalReferences > 0,
      totalReferences,
      categories,
    }
  }

  /**
   * Fetch full Unit of Measure details + live ERP usage summary
   */
  static async getUnitById(unitId: bigint | string): Promise<UnitOfMeasureDetailDTO> {
    const id = BigInt(unitId)
    const [unit, usage] = await Promise.all([
      prisma.unitOfMeasure.findUnique({
        where: { id },
        include: { category: true },
      }),
      this.getUnitUsage(id),
    ])

    if (!unit) {
      throw new Error(`Unit of measure ID ${unitId} not found`)
    }

    return {
      id: unit.id.toString(),
      categoryId: unit.categoryId,
      categoryCode: unit.category.code,
      categoryName: unit.category.name,
      code: unit.code,
      name: unit.name,
      symbol: unit.symbol,
      isBaseUnit: unit.isBaseUnit,
      factorToBase: unit.factorToBase.toString(),
      decimalPlaces: unit.decimalPlaces,
      isActive: unit.isActive,
      createdAt: unit.createdAt.toISOString(),
      updatedAt: unit.updatedAt.toISOString(),
      usage,
    }
  }

  /**
   * Update Unit of Measure with usage-aware structural locking and base-unit invariants
   */
  static async updateUnit(input: UpdateUnitOfMeasureInput) {
    const existing = await prisma.unitOfMeasure.findUnique({
      where: { id: input.unitId },
      include: { category: true },
    })

    if (!existing) {
      throw new Error(`Unit of measure ID ${input.unitId} not found`)
    }

    const usage = await this.getUnitUsage(input.unitId)
    const normalizedCode = input.code.trim().toUpperCase()
    const normalizedName = input.name.trim()
    const normalizedSymbol = input.symbol ? input.symbol.trim() : null
    const normalizedFactor = input.isBaseUnit ? '1.0' : input.factorToBase.trim()

    const factorNum = Number(normalizedFactor)
    if (!Number.isFinite(factorNum) || factorNum <= 0) {
      throw new Error('Factor to base must be strictly positive')
    }
    if (input.isBaseUnit && factorNum !== 1.0) {
      throw new Error('Base unit factor to base must equal exactly 1.0')
    }

    if (usage.isUsed) {
      if (input.categoryId !== existing.categoryId) {
        throw new Error(
          'UOM_STRUCTURAL_LOCKED: Measurement category cannot be changed because this unit is already referenced in ERP records.'
        )
      }
      if (normalizedCode !== existing.code) {
        throw new Error(
          'UOM_STRUCTURAL_LOCKED: Unit code cannot be changed because this unit is already referenced in ERP records.'
        )
      }
      if (input.isBaseUnit !== existing.isBaseUnit) {
        throw new Error(
          'UOM_STRUCTURAL_LOCKED: Base unit designation cannot be changed because this unit is already referenced in ERP records.'
        )
      }
      if (factorNum !== Number(existing.factorToBase)) {
        throw new Error(
          'UOM_STRUCTURAL_LOCKED: Conversion factor cannot be changed because this unit is already referenced in ERP records.'
        )
      }
    }

    const [targetCategory, duplicateCode, otherBaseUnit] = await Promise.all([
      prisma.unitCategory.findUnique({ where: { id: input.categoryId } }),
      prisma.unitOfMeasure.findFirst({
        where: { code: normalizedCode, id: { not: existing.id } },
        select: { id: true },
      }),
      input.isBaseUnit
        ? prisma.unitOfMeasure.findFirst({
            where: {
              categoryId: input.categoryId,
              isBaseUnit: true,
              id: { not: existing.id },
            },
            select: { id: true, code: true },
          })
        : Promise.resolve(null),
    ])

    if (!targetCategory || (!targetCategory.isActive && input.categoryId !== existing.categoryId)) {
      throw new Error(`Measurement category ID ${input.categoryId} is invalid or inactive`)
    }
    if (duplicateCode) {
      throw new Error(`Unit code '${normalizedCode}' already exists`)
    }
    if (otherBaseUnit) {
      throw new Error(
        `Category already has a designated base unit (${otherBaseUnit.code}). Only one base unit is allowed per category.`
      )
    }

    const after = await prisma.unitOfMeasure.update({
      where: { id: existing.id },
      data: {
        categoryId: input.categoryId,
        code: normalizedCode,
        name: normalizedName,
        symbol: normalizedSymbol,
        isBaseUnit: input.isBaseUnit,
        factorToBase: normalizedFactor,
        decimalPlaces: input.decimalPlaces,
        isActive: input.isActive,
      },
      include: { category: true },
    })

    return { before: existing, after }
  }
}

