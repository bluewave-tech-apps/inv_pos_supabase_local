/**
 * Quantity Tier Evaluator Service
 * Feature: 012-price-list-engine
 * @module modules/pricing/services/quantity-tier-evaluator.service
 */

import { Decimal } from 'decimal.js'
import { isQuantityInTier, formatDecimal4 } from '../utils/pricing-math'
import type { PriceListItemDTO, PriceListQuantityTierDTO } from '../types/pricing.types'

export interface TierEvaluationResult {
  hasTierApplied: boolean
  matchedTier: PriceListQuantityTierDTO | null
  baseUnitPrice: string
  finalUnitPrice: string
  explanation?: string
}

export class QuantityTierEvaluatorService {
  /**
   * Evaluate whether a sales line quantity qualifies for a volume discount tier.
   */
  static evaluateTier(
    item: PriceListItemDTO,
    quantity: string | Decimal,
    tiersEnabled = true
  ): TierEvaluationResult {
    const baseUnitPrice = item.unitPrice

    if (!tiersEnabled || !item.quantityTiers || item.quantityTiers.length === 0) {
      return {
        hasTierApplied: false,
        matchedTier: null,
        baseUnitPrice,
        finalUnitPrice: baseUnitPrice,
        explanation: 'Base unit price applied (no active volume tiers)',
      }
    }

    // Evaluate tiers in order
    for (const tier of item.quantityTiers) {
      if (isQuantityInTier(quantity, tier.minQuantity, tier.maxQuantity)) {
        return {
          hasTierApplied: true,
          matchedTier: tier,
          baseUnitPrice,
          finalUnitPrice: tier.unitPrice,
          explanation: `Volume discount tier applied (Qty range: [${tier.minQuantity}, ${tier.maxQuantity ?? '∞'})): Unit price ${tier.unitPrice}`,
        }
      }
    }

    return {
      hasTierApplied: false,
      matchedTier: null,
      baseUnitPrice,
      finalUnitPrice: baseUnitPrice,
      explanation: 'Base unit price applied (quantity did not cross tier thresholds)',
    }
  }
}
