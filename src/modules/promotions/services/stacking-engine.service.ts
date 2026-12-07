import Decimal from 'decimal.js'
import type { EvaluatedGiftDescriptor } from './reward-evaluator.service'
import { toPromoDecimal } from '../utils/promotion-math'

export interface StackingCandidate {
  promotionId: string
  promotionVersionId: string
  code: string
  name: string
  priority: number
  isStackable: boolean
  isExclusive: boolean
  stackingGroup?: string | null
  excludedPromotionIds: string[]
  discountAmount: string
  uncappedDiscountAmount?: string
  wasCapped?: boolean
  capAmount?: string | null
  allocationType: string
  eligibleLineIds: string[]
  perLineDirectDiscounts?: Record<string, string>
  gifts: EvaluatedGiftDescriptor[]
}

export interface StackingDecision {
  accepted: StackingCandidate[]
  rejected: Array<{ promotionId: string; code: string; name: string; reason: string }>
  totalDiscountAmount: string
}

export class StackingEngineService {
  /**
   * Deterministic conflict resolution & stacking cap enforcement.
   * Tie-breaking: priority ASC -> higher discount DESC -> promotionId ASC.
   */
  resolveStacking(params: {
    candidates: StackingCandidate[]
    cartSubtotal: string | number
    maxStackingDepth: number
    maxCombinedDiscountPercent: string | number
  }): StackingDecision {
    const subtotal = Decimal.max(0, toPromoDecimal(params.cartSubtotal))
    const maxCapAmount = subtotal
      .mul(toPromoDecimal(params.maxCombinedDiscountPercent))
      .div(100)
      .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)

    const sorted = [...params.candidates].sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority
      const discCmp = toPromoDecimal(b.discountAmount).comparedTo(
        toPromoDecimal(a.discountAmount)
      )
      if (discCmp !== 0) return discCmp
      return Number(a.promotionId) - Number(b.promotionId)
    })

    const accepted: StackingCandidate[] = []
    const rejected: Array<{
      promotionId: string
      code: string
      name: string
      reason: string
    }> = []

    const activeGroups = new Set<string>()
    const excludedIds = new Set<string>()
    let accumulatedDiscount = new Decimal(0)
    let lockedExclusive = false

    for (const cand of sorted) {
      if (lockedExclusive) {
        rejected.push({
          promotionId: cand.promotionId,
          code: cand.code,
          name: cand.name,
          reason: 'Blocked by a higher-priority exclusive promotion',
        })
        continue
      }

      if (excludedIds.has(cand.promotionId)) {
        rejected.push({
          promotionId: cand.promotionId,
          code: cand.code,
          name: cand.name,
          reason: 'Explicitly excluded by an already-applied promotion',
        })
        continue
      }

      if (
        cand.stackingGroup &&
        activeGroups.has(cand.stackingGroup)
      ) {
        rejected.push({
          promotionId: cand.promotionId,
          code: cand.code,
          name: cand.name,
          reason: `Blocked by stacking group conflict (${cand.stackingGroup})`,
        })
        continue
      }

      if (accepted.length >= params.maxStackingDepth) {
        rejected.push({
          promotionId: cand.promotionId,
          code: cand.code,
          name: cand.name,
          reason: `Maximum stacking depth (${params.maxStackingDepth}) reached`,
        })
        continue
      }

      if (accepted.length > 0 && !cand.isStackable) {
        rejected.push({
          promotionId: cand.promotionId,
          code: cand.code,
          name: cand.name,
          reason: 'Promotion is marked non-stackable',
        })
        continue
      }

      const rawDisc = toPromoDecimal(cand.discountAmount)
      const headroom = Decimal.max(0, maxCapAmount.minus(accumulatedDiscount))
      const cappedDisc = Decimal.min(rawDisc, headroom, subtotal.minus(accumulatedDiscount))

      if (cappedDisc.lte(0) && cand.gifts.length === 0) {
        rejected.push({
          promotionId: cand.promotionId,
          code: cand.code,
          name: cand.name,
          reason: 'Combined maximum discount cap reached',
        })
        continue
      }

      const cappedAmountStr = cappedDisc.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4)
      const cappedByStacking = cappedDisc.lt(rawDisc)
      const adjustedCandidate: StackingCandidate = {
        ...cand,
        discountAmount: cappedAmountStr,
        uncappedDiscountAmount:
          cand.uncappedDiscountAmount ?? rawDisc.toDecimalPlaces(4).toFixed(4),
        wasCapped: Boolean(cand.wasCapped) || cappedByStacking,
        capAmount: cappedByStacking ? cappedAmountStr : (cand.capAmount ?? null),
      }
      accepted.push(adjustedCandidate)
      accumulatedDiscount = accumulatedDiscount.plus(cappedDisc)

      if (cand.stackingGroup) activeGroups.add(cand.stackingGroup)
      for (const ex of cand.excludedPromotionIds) excludedIds.add(ex)
      if (cand.isExclusive || !cand.isStackable) {
        lockedExclusive = true
      }
    }

    return {
      accepted,
      rejected,
      totalDiscountAmount: accumulatedDiscount.toDecimalPlaces(4).toFixed(4),
    }
  }
}

export const stackingEngineService = new StackingEngineService()

