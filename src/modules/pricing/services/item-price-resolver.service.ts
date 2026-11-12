/**
 * Item Price Resolver Service
 * Feature: 012-price-list-engine
 * @module modules/pricing/services/item-price-resolver.service
 */

import { prisma } from '@/lib/db/prisma'
import { formatDecimal4 } from '../utils/pricing-math'
import type { PriceListItemDTO, PriceSource } from '../types/pricing.types'

export interface ItemPriceResolutionResult {
  item: PriceListItemDTO | null
  priceSource: PriceSource | null
}

export class ItemPriceResolverService {
  /**
   * Resolve selling price for an item within a specific version,
   * checking exact variant match first and falling back to base product if enabled.
   */
  static async resolveItemPrice(params: {
    versionId: string | bigint
    productId: string | bigint
    variantId?: string | bigint | null
    unitOfMeasureId: string | bigint
    variantFallbackToProduct?: boolean
  }): Promise<ItemPriceResolutionResult> {
    const p = prisma as any
    const versionIdBigInt = BigInt(params.versionId)
    const productIdBigInt = BigInt(params.productId)
    const variantIdBigInt = params.variantId ? BigInt(params.variantId) : null
    const uomIdBigInt = BigInt(params.unitOfMeasureId)
    const fallbackToProduct = params.variantFallbackToProduct ?? true

    // Step 1: Exact Variant Match
    if (variantIdBigInt) {
      const variantItem = await p.priceListItem.findFirst({
        where: {
          priceListVersionId: versionIdBigInt,
          productId: productIdBigInt,
          productVariantId: variantIdBigInt,
          unitOfMeasureId: uomIdBigInt,
          isActive: true,
        },
        include: {
          product: { select: { productCode: true, name: true, primarySku: true } },
          variant: { select: { variantCode: true, variantName: true, sku: true } },
          unitOfMeasure: { select: { code: true, name: true } },
          quantityTiers: { orderBy: { minQuantity: 'asc' } },
        },
      })

      if (variantItem) {
        return {
          item: this.formatItemDto(variantItem),
          priceSource: 'VARIANT',
        }
      }
    }

    // Step 2: Base Product Match (or Fallback if variant was unpriced)
    const isFallback = Boolean(variantIdBigInt && fallbackToProduct)
    const productItem = await p.priceListItem.findFirst({
      where: {
        priceListVersionId: versionIdBigInt,
        productId: productIdBigInt,
        productVariantId: null,
        unitOfMeasureId: uomIdBigInt,
        isActive: true,
      },
      include: {
        product: { select: { productCode: true, name: true, primarySku: true } },
        variant: { select: { variantCode: true, variantName: true, sku: true } },
        unitOfMeasure: { select: { code: true, name: true } },
        quantityTiers: { orderBy: { minQuantity: 'asc' } },
      },
    })

    if (productItem) {
      return {
        item: this.formatItemDto(productItem),
        priceSource: isFallback ? 'PRODUCT_FALLBACK' : 'VARIANT',
      }
    }

    // Step 3: Not Found in this Version
    return {
      item: null,
      priceSource: null,
    }
  }

  private static formatItemDto(item: any): PriceListItemDTO {
    return {
      id: item.id.toString(),
      priceListVersionId: item.priceListVersionId.toString(),
      productId: item.productId.toString(),
      productCode: item.product?.productCode,
      productName: item.product?.name,
      productVariantId: item.productVariantId?.toString() ?? null,
      variantCode: item.variant?.variantCode ?? null,
      variantName: item.variant?.variantName ?? null,
      sku: item.variant?.sku ?? item.product?.primarySku ?? null,
      unitOfMeasureId: item.unitOfMeasureId.toString(),
      unitOfMeasureCode: item.unitOfMeasure?.code,
      unitOfMeasureName: item.unitOfMeasure?.name,
      unitPrice: formatDecimal4(item.unitPrice),
      isActive: item.isActive,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
      quantityTiers: item.quantityTiers?.map((t: any) => ({
        id: t.id.toString(),
        priceListItemId: t.priceListItemId.toString(),
        tierSequence: t.tierSequence,
        minQuantity: formatDecimal4(t.minQuantity),
        maxQuantity: t.maxQuantity ? formatDecimal4(t.maxQuantity) : null,
        unitPrice: formatDecimal4(t.unitPrice),
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
    }
  }
}
