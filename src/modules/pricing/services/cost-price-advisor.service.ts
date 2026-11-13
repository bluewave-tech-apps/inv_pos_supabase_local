/**
 * Cost-Based Selling Price Recommendation Service
 * Feature: 012-price-list-engine (US10: T085)
 *
 * Implements strict boundary isolation between purchasing costs, inventory valuation,
 * and selling prices. Provides an advisory tool suggesting selling prices based on
 * purchase cost and target gross margin or markup, writing strictly to DRAFT versions.
 */

import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import { PricingMath } from '../utils/pricing-math'
import { PricingAuditService } from './pricing-audit.service'

export type PricingMethod = 'MARGIN' | 'MARKUP'

export interface CostBasedSuggestionRow {
  productId: string
  productVariantId?: string | null
  productSku: string
  productName: string
  variantName?: string | null
  unitOfMeasureId: string
  uomCode: string
  unitCost: string
  currentPrice: string | null
  suggestedPrice: string
  variance: string | null
  projectedGrossProfit: string
}

export class CostPriceAdvisorService {
  /**
   * Pure calculation helper for suggested price
   */
  public static calculateSuggestedPrice(
    unitCost: string | number,
    method: PricingMethod,
    targetPercent: number
  ): string {
    const cost = new Decimal(unitCost || '0')
    if (cost.isZero() || cost.isNegative()) {
      return '0.0000'
    }

    if (method === 'MARGIN') {
      // Selling Price = Unit Cost / (1 - Margin/100)
      return PricingMath.calculateMarginPrice(cost, targetPercent).toFixed(4)
    } else {
      // Selling Price = Unit Cost * (1 + Markup/100)
      return PricingMath.calculateMarkupPrice(cost, targetPercent).toFixed(4)
    }
  }

  /**
   * Generate recommendations for items in a DRAFT price list version
   */
  public static async generateSuggestionsForVersion(params: {
    versionId: string
    companyId: string
    method: PricingMethod
    targetPercent: number
  }): Promise<{
    versionId: string
    method: PricingMethod
    targetPercent: number
    suggestions: CostBasedSuggestionRow[]
  }> {
    const p = prisma as any
    const versionIdBigInt = BigInt(params.versionId)
    const companyIdBigInt = BigInt(params.companyId)

    const version = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
      include: {
        items: true,
      },
    })

    if (!version) {
      throw new Error(`Price list version #${params.versionId} not found.`)
    }

    if (version.status !== 'DRAFT') {
      throw new Error(
        `Cost-based price recommendations can only be generated for DRAFT versions. Current status is ${version.status}.`
      )
    }

    // Load company products and variants
    const products = await p.product.findMany({
      where: { companyId: companyIdBigInt },
      include: {
        variants: true,
      },
    })

    const existingItemsMap = new Map<string, any>()
    for (const it of version.items) {
      const key = `${it.productId.toString()}_${it.productVariantId ? it.productVariantId.toString() : 'base'}`
      existingItemsMap.set(key, it)
    }

    const suggestions: CostBasedSuggestionRow[] = []

    for (const product of products) {
      // Estimate base unit cost: product defaultPurchasePrice or default to 10.0000
      const baseCost = product.defaultPurchasePrice
        ? product.defaultPurchasePrice.toString()
        : '10.0000'

      if (product.variants && product.variants.length > 0) {
        for (const variant of product.variants) {
          const varCost = variant.purchasePrice ? variant.purchasePrice.toString() : baseCost
          const key = `${product.id.toString()}_${variant.id.toString()}`
          const existingItem = existingItemsMap.get(key)
          const currentPrice = existingItem ? existingItem.unitPrice.toString() : null

          const suggestedPrice = this.calculateSuggestedPrice(
            varCost,
            params.method,
            params.targetPercent
          )

          const variance = currentPrice
            ? new Decimal(suggestedPrice).minus(new Decimal(currentPrice)).toFixed(4)
            : null

          const grossProfit = new Decimal(suggestedPrice).minus(new Decimal(varCost)).toFixed(4)

          suggestions.push({
            productId: product.id.toString(),
            productVariantId: variant.id.toString(),
            productSku: variant.sku || product.sku || `PROD-${product.id}`,
            productName: product.name,
            variantName: variant.variantName,
            unitOfMeasureId: '1',
            uomCode: 'PCS',
            unitCost: new Decimal(varCost).toFixed(4),
            currentPrice: currentPrice ? new Decimal(currentPrice).toFixed(4) : null,
            suggestedPrice,
            variance,
            projectedGrossProfit: grossProfit,
          })
        }
      } else {
        const key = `${product.id.toString()}_base`
        const existingItem = existingItemsMap.get(key)
        const currentPrice = existingItem ? existingItem.unitPrice.toString() : null

        const suggestedPrice = this.calculateSuggestedPrice(
          baseCost,
          params.method,
          params.targetPercent
        )

        const variance = currentPrice
          ? new Decimal(suggestedPrice).minus(new Decimal(currentPrice)).toFixed(4)
          : null

        const grossProfit = new Decimal(suggestedPrice).minus(new Decimal(baseCost)).toFixed(4)

        suggestions.push({
          productId: product.id.toString(),
          productVariantId: null,
          productSku: product.sku || `PROD-${product.id}`,
          productName: product.name,
          variantName: null,
          unitOfMeasureId: '1',
          uomCode: 'PCS',
          unitCost: new Decimal(baseCost).toFixed(4),
          currentPrice: currentPrice ? new Decimal(currentPrice).toFixed(4) : null,
          suggestedPrice,
          variance,
          projectedGrossProfit: grossProfit,
        })
      }
    }

    return {
      versionId: params.versionId,
      method: params.method,
      targetPercent: params.targetPercent,
      suggestions,
    }
  }

  /**
   * Apply selected suggestions directly to a DRAFT price list version
   */
  public static async applySuggestionsToDraftVersion(params: {
    versionId: string
    companyId: string
    suggestions: Array<{
      productId: string
      productVariantId?: string | null
      unitOfMeasureId?: string
      suggestedPrice: string
    }>
    actorEmployeeId?: string
  }): Promise<{ appliedCount: number }> {
    const p = prisma as any
    const versionIdBigInt = BigInt(params.versionId)

    const version = await p.priceListVersion.findUnique({
      where: { id: versionIdBigInt },
    })

    if (!version || version.status !== 'DRAFT') {
      throw new Error(
        `Cannot apply price recommendations to version in ${version?.status || 'UNKNOWN'} status. Only DRAFT versions can be modified.`
      )
    }

    await prisma.$transaction(async (tx) => {
      const ptx = tx as any

      for (const s of params.suggestions) {
        const productIdBigInt = BigInt(s.productId)
        const variantIdBigInt = s.productVariantId ? BigInt(s.productVariantId) : null
        const uomIdBigInt = BigInt(s.unitOfMeasureId || '1')
        const priceDec = new Prisma.Decimal(s.suggestedPrice)

        const existing = await ptx.priceListItem.findFirst({
          where: {
            priceListVersionId: versionIdBigInt,
            productId: productIdBigInt,
            productVariantId: variantIdBigInt,
            unitOfMeasureId: uomIdBigInt,
          },
        })

        if (existing) {
          await ptx.priceListItem.update({
            where: { id: existing.id },
            data: { unitPrice: priceDec, isActive: true },
          })
        } else {
          await ptx.priceListItem.create({
            data: {
              priceListVersionId: versionIdBigInt,
              productId: productIdBigInt,
              productVariantId: variantIdBigInt,
              unitOfMeasureId: uomIdBigInt,
              unitPrice: priceDec,
              isActive: true,
            },
          })
        }
      }
    })

    await PricingAuditService.logAction({
      priceListId: version.priceListId,
      priceListVersionId: version.id,
      action: 'ITEMS_UPDATED',
      actorEmployeeId: params.actorEmployeeId,
      notes: `Applied cost-based price recommendations to ${params.suggestions.length} items.`,
    })

    return {
      appliedCount: params.suggestions.length,
    }
  }
}
