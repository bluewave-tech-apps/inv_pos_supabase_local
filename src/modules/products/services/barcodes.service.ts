import { prisma } from '@/lib/db/prisma'
import type { AddBarcode } from '../schemas/sku-barcode.schema'
import type { BarcodeDto, BarcodeResolutionResultDto } from '../types/products.types'

export class BarcodeCollisionError extends Error {
  constructor(barcode: string) {
    super(`Barcode '${barcode}' is already registered in your company catalog.`)
    this.name = 'BarcodeCollisionError'
  }
}

export class BarcodesService {
  /**
   * Add a scannable barcode; enforces company uniqueness and primary designation
   */
  static async addBarcode(companyId: bigint, input: AddBarcode): Promise<BarcodeDto> {
    const productId = BigInt(input.productId)
    const variantId = input.variantId ? BigInt(input.variantId) : null
    const barcodeTrimmed = input.barcode.trim()

    // Check company-wide uniqueness
    const existing = await prisma.productBarcode.findFirst({
      where: {
        companyId,
        barcode: barcodeTrimmed,
        isActive: true,
      },
    })

    if (existing) {
      throw new BarcodeCollisionError(barcodeTrimmed)
    }

    // Determine if this is the first barcode for this entity
    const existingCount = await prisma.productBarcode.count({
      where: {
        companyId,
        productId,
        variantId,
        isActive: true,
      },
    })

    const shouldBePrimary = input.isPrimary || existingCount === 0

    const created = await prisma.$transaction(async (tx) => {
      // If marking as primary, demote existing primary barcodes
      if (shouldBePrimary) {
        await tx.productBarcode.updateMany({
          where: {
            companyId,
            productId,
            variantId,
            isPrimary: true,
          },
          data: { isPrimary: false },
        })
      }

      return tx.productBarcode.create({
        data: {
          companyId,
          productId,
          variantId,
          barcode: barcodeTrimmed,
          barcodeType: input.barcodeType,
          uomId: input.uomId ? BigInt(input.uomId) : null,
          isPrimary: shouldBePrimary,
          isActive: true,
        },
        include: {
          uom: { select: { name: true } },
        },
      })
    })

    return {
      id: created.id.toString(),
      productId: created.productId.toString(),
      variantId: created.variantId ? created.variantId.toString() : null,
      barcode: created.barcode,
      barcodeType: created.barcodeType,
      uomId: created.uomId ? created.uomId.toString() : null,
      uomName: created.uom?.name || null,
      isPrimary: created.isPrimary,
      isActive: created.isActive,
      createdAt: created.createdAt.toISOString(),
    }
  }

  /**
   * Remove/deactivate a barcode
   */
  static async removeBarcode(
    companyId: bigint,
    barcodeId: string
  ): Promise<{ success: boolean }> {
    const id = BigInt(barcodeId)
    const barcode = await prisma.productBarcode.findUnique({
      where: { id },
    })

    if (!barcode || barcode.companyId !== companyId) {
      throw new Error(`Barcode ID ${barcodeId} not found`)
    }

    await prisma.$transaction(async (tx) => {
      await tx.productBarcode.delete({
        where: { id },
      })

      // If the deleted barcode was primary, promote another active barcode if one exists
      if (barcode.isPrimary) {
        const nextBarcode = await tx.productBarcode.findFirst({
          where: {
            companyId,
            productId: barcode.productId,
            variantId: barcode.variantId,
            isActive: true,
          },
          orderBy: { createdAt: 'asc' },
        })

        if (nextBarcode) {
          await tx.productBarcode.update({
            where: { id: nextBarcode.id },
            data: { isPrimary: true },
          })
        }
      }
    })

    return { success: true }
  }

  /**
   * List barcodes for a product or variant
   */
  static async getProductBarcodes(
    companyId: bigint,
    productId: string,
    variantId?: string | null
  ): Promise<BarcodeDto[]> {
    const barcodes = await prisma.productBarcode.findMany({
      where: {
        companyId,
        productId: BigInt(productId),
        variantId: variantId ? BigInt(variantId) : null,
        isActive: true,
      },
      include: {
        uom: { select: { name: true } },
      },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    })

    return barcodes.map((b) => ({
      id: b.id.toString(),
      productId: b.productId.toString(),
      variantId: b.variantId ? b.variantId.toString() : null,
      barcode: b.barcode,
      barcodeType: b.barcodeType,
      uomId: b.uomId ? b.uomId.toString() : null,
      uomName: b.uom?.name || null,
      isPrimary: b.isPrimary,
      isActive: b.isActive,
      createdAt: b.createdAt.toISOString(),
    }))
  }

  /**
   * High-speed POS / Scanner barcode resolution (< 200ms)
   */
  static async resolveBarcode(
    companyId: bigint,
    barcodeString: string
  ): Promise<BarcodeResolutionResultDto> {
    const normalizedBarcode = barcodeString.trim()

    const barcodeRecord = await prisma.productBarcode.findFirst({
      where: {
        companyId,
        barcode: normalizedBarcode,
        isActive: true,
      },
      include: {
        product: {
          select: {
            id: true,
            productCode: true,
            name: true,
            primarySku: true,
            baseUomId: true,
            baseUom: { select: { id: true, name: true } },
          },
        },
        variant: {
          select: {
            id: true,
            variantCode: true,
            variantName: true,
            sku: true,
            baseUomId: true,
            baseUom: { select: { id: true, name: true } },
          },
        },
        uom: { select: { id: true, name: true } },
      },
    })

    if (!barcodeRecord || !barcodeRecord.product) {
      return {
        matched: false,
        productId: '',
        productCode: '',
        productName: '',
        variantId: null,
        variantName: null,
        sku: '',
        barcode: normalizedBarcode,
        barcodeType: 'EAN13',
        uomId: '',
        uomName: '',
        conversionFactorToBase: '1.000000000000',
      }
    }

    const { product, variant, uom } = barcodeRecord
    const resolvedUomId = uom?.id || variant?.baseUomId || product.baseUomId
    const resolvedUomName = uom?.name || variant?.baseUom?.name || product.baseUom.name

    let conversionFactorToBase = '1.000000000000'
    // If the barcode UOM differs from the master base UOM, look up the conversion factor
    if (resolvedUomId !== product.baseUomId) {
      const conversion = await prisma.productUnitConversion.findFirst({
        where: {
          companyId,
          productId: product.id,
          variantId: variant?.id || null,
          fromUomId: resolvedUomId,
          toUomId: product.baseUomId,
          isActive: true,
        },
      })
      if (conversion) {
        conversionFactorToBase = conversion.conversionFactor.toString()
      }
    }

    return {
      matched: true,
      productId: product.id.toString(),
      productCode: product.productCode,
      productName: product.name,
      variantId: variant ? variant.id.toString() : null,
      variantName: variant?.variantName || null,
      sku: variant ? variant.sku : product.primarySku,
      barcode: barcodeRecord.barcode,
      barcodeType: barcodeRecord.barcodeType,
      uomId: resolvedUomId.toString(),
      uomName: resolvedUomName,
      conversionFactorToBase,
    }
  }
}

