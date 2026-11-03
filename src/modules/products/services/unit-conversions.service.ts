import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type { AddUnitConversion, CalculateBaseQuantity } from '../schemas/unit-conversion.schema'
import type { ProductUnitConversionDto } from '../types/products.types'

export class UnitConversionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UnitConversionError'
  }
}

export class UnitConversionsService {
  /**
   * Add or update a high-precision UOM conversion ratio
   */
  static async addUnitConversion(
    companyId: bigint,
    input: AddUnitConversion
  ): Promise<ProductUnitConversionDto> {
    const productId = BigInt(input.productId)
    const variantId = input.variantId ? BigInt(input.variantId) : null
    const fromUomId = BigInt(input.fromUomId)
    const toUomId = BigInt(input.toUomId)

    if (fromUomId === toUomId) {
      throw new UnitConversionError('Cannot configure conversion between identical units of measure.')
    }

    const factor = new Decimal(input.conversionFactor)
    if (factor.lte(0)) {
      throw new UnitConversionError('Conversion factor must be greater than zero.')
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
    })
    if (!product || product.companyId !== companyId || product.deletedAt !== null) {
      throw new UnitConversionError(`Product ID ${input.productId} not found.`)
    }

    // Upsert conversion rule
    const existing = await prisma.productUnitConversion.findFirst({
      where: {
        companyId,
        productId,
        variantId,
        fromUomId,
        toUomId,
      },
    })

    const record = existing
      ? await prisma.productUnitConversion.update({
          where: { id: existing.id },
          data: {
            conversionFactor: new Prisma.Decimal(factor.toFixed(12)),
            isActive: true,
          },
          include: {
            fromUom: { select: { id: true, code: true, name: true } },
            toUom: { select: { id: true, code: true, name: true } },
          },
        })
      : await prisma.productUnitConversion.create({
          data: {
            companyId,
            productId,
            variantId,
            fromUomId,
            toUomId,
            conversionFactor: new Prisma.Decimal(factor.toFixed(12)),
            isActive: true,
          },
          include: {
            fromUom: { select: { id: true, code: true, name: true } },
            toUom: { select: { id: true, code: true, name: true } },
          },
        })

    return {
      id: record.id.toString(),
      companyId: record.companyId.toString(),
      productId: record.productId.toString(),
      variantId: record.variantId ? record.variantId.toString() : null,
      fromUomId: record.fromUomId.toString(),
      fromUomCode: record.fromUom.code,
      fromUomName: record.fromUom.name,
      toUomId: record.toUomId.toString(),
      toUomCode: record.toUom.code,
      toUomName: record.toUom.name,
      conversionFactor: record.conversionFactor.toString(),
      isActive: record.isActive,
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    }
  }

  /**
   * Retrieve active unit conversions for a product / variant
   */
  static async getUnitConversions(
    companyId: bigint,
    productId: string,
    variantId?: string | null
  ): Promise<ProductUnitConversionDto[]> {
    const records = await prisma.productUnitConversion.findMany({
      where: {
        companyId,
        productId: BigInt(productId),
        variantId: variantId ? BigInt(variantId) : null,
        isActive: true,
      },
      include: {
        fromUom: { select: { id: true, code: true, name: true } },
        toUom: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: 'asc' },
    })

    return records.map((r) => ({
      id: r.id.toString(),
      companyId: r.companyId.toString(),
      productId: r.productId.toString(),
      variantId: r.variantId ? r.variantId.toString() : null,
      fromUomId: r.fromUomId.toString(),
      fromUomCode: r.fromUom.code,
      fromUomName: r.fromUom.name,
      toUomId: r.toUomId.toString(),
      toUomCode: r.toUom.code,
      toUomName: r.toUom.name,
      conversionFactor: r.conversionFactor.toString(),
      isActive: r.isActive,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }))
  }

  /**
   * Calculate exact base quantity from packaging unit without rounding drift (Decimal 24,12)
   */
  static async calculateBaseQuantity(
    companyId: bigint,
    input: CalculateBaseQuantity
  ): Promise<{ baseQuantity: string; baseUomId: string; baseUomName: string }> {
    const productId = BigInt(input.productId)
    const variantId = input.variantId ? BigInt(input.variantId) : null
    const fromUomId = BigInt(input.fromUomId)
    const quantity = new Decimal(input.quantity)

    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        baseUom: { select: { id: true, name: true } },
      },
    })

    if (!product || product.companyId !== companyId || product.deletedAt !== null) {
      throw new UnitConversionError(`Product ID ${input.productId} not found.`)
    }

    // If unit matches base unit, no conversion needed
    if (fromUomId === product.baseUomId) {
      return {
        baseQuantity: quantity.toFixed(12),
        baseUomId: product.baseUomId.toString(),
        baseUomName: product.baseUom.name,
      }
    }

    // Look up conversion ratio
    const conversion = await prisma.productUnitConversion.findFirst({
      where: {
        companyId,
        productId,
        variantId,
        fromUomId,
        toUomId: product.baseUomId,
        isActive: true,
      },
    })

    if (!conversion) {
      throw new UnitConversionError(
        `No conversion ratio defined between packaging unit ID ${input.fromUomId} and base stocking unit '${product.baseUom.name}'.`
      )
    }

    const factor = new Decimal(conversion.conversionFactor.toString())
    const calculatedBase = quantity.times(factor)

    return {
      baseQuantity: calculatedBase.toFixed(12),
      baseUomId: product.baseUomId.toString(),
      baseUomName: product.baseUom.name,
    }
  }

  /**
   * Remove a unit conversion rule
   */
  static async removeUnitConversion(
    companyId: bigint,
    conversionId: string
  ): Promise<{ success: boolean }> {
    const id = BigInt(conversionId)
    const record = await prisma.productUnitConversion.findUnique({
      where: { id },
    })

    if (!record || record.companyId !== companyId) {
      throw new UnitConversionError(`Unit conversion ID ${conversionId} not found.`)
    }

    await prisma.productUnitConversion.delete({
      where: { id },
    })

    return { success: true }
  }
}
