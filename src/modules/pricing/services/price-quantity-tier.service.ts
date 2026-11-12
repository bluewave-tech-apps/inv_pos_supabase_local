/**
 * Quantity Tier Valuation & Management Service
 * Feature: 012-price-list-engine
 * @module modules/pricing/services/price-quantity-tier.service
 */

import { prisma } from '@/lib/db/prisma'
import { Decimal } from 'decimal.js'
import {
  validateQuantityTiersContinuity,
  isQuantityInTier,
  formatDecimal4,
} from '../utils/pricing-math'
import { PriceListVersionService } from './price-list-version.service'
import type { PriceListQuantityTierDTO } from '../types/pricing.types'
import type { QuantityTierInput } from '../schemas/price-item.schema'

export class PriceQuantityTierService {
  /**
   * Set and replace all quantity tiers on a price list item with strict continuity checks
   */
  static async setItemTiers(
    priceListItemId: string | bigint,
    tiers: QuantityTierInput[]
  ): Promise<PriceListQuantityTierDTO[]> {
    const p = prisma as any
    const itemIdBigInt = BigInt(priceListItemId)

    // 1. Verify item and immutability
    const item = await p.priceListItem.findUnique({
      where: { id: itemIdBigInt },
      include: { version: true },
    })

    if (!item) {
      throw new Error(`PRICE_ITEM_NOT_FOUND: Price list item ${priceListItemId} was not found.`)
    }

    if (PriceListVersionService.isVersionImmutable(item.version.status)) {
      throw new Error(`CANNOT_MODIFY_IMMUTABLE_VERSION: Version is ${item.version.status}. Modifying tiers is prohibited.`)
    }

    // 2. Validate tiers continuity and non-overlap
    if (tiers && tiers.length > 0) {
      const validation = validateQuantityTiersContinuity(
        tiers.map((t) => ({
          minQuantity: t.minQuantity,
          maxQuantity: t.maxQuantity ?? null,
        }))
      )
      if (!validation.isValid) {
        throw new Error(`INVALID_QUANTITY_TIERS: ${validation.error}`)
      }
    }

    // 3. Atomically replace tiers
    const createdTiers = await p.$transaction(async (tx: any) => {
      await tx.priceListQuantityTier.deleteMany({
        where: { priceListItemId: itemIdBigInt },
      })

      const results = []
      let seq = 1
      for (const tier of tiers) {
        const created = await tx.priceListQuantityTier.create({
          data: {
            priceListItemId: itemIdBigInt,
            tierSequence: tier.tierSequence ?? seq++,
            minQuantity: new Decimal(tier.minQuantity),
            maxQuantity: tier.maxQuantity ? new Decimal(tier.maxQuantity) : null,
            unitPrice: new Decimal(tier.unitPrice),
          },
        })
        results.push(created)
      }
      return results
    })

    return createdTiers.map((t: any) => ({
      id: t.id.toString(),
      priceListItemId: t.priceListItemId.toString(),
      tierSequence: t.tierSequence,
      minQuantity: formatDecimal4(t.minQuantity),
      maxQuantity: t.maxQuantity ? formatDecimal4(t.maxQuantity) : null,
      unitPrice: formatDecimal4(t.unitPrice),
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    }))
  }

  /**
   * Find matching tier for a normalized quantity
   */
  static findMatchingTier(
    tiers: PriceListQuantityTierDTO[],
    normalizedQuantity: string | Decimal
  ): PriceListQuantityTierDTO | null {
    if (!tiers || tiers.length === 0) {
      return null
    }

    for (const tier of tiers) {
      if (isQuantityInTier(normalizedQuantity, tier.minQuantity, tier.maxQuantity)) {
        return tier
      }
    }

    return null
  }
}
