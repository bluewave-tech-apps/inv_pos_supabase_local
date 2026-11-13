/**
 * Promotion & Coupon Engine Decimal Arithmetic & Penny-Reconciled Allocation Helpers
 * Feature: 013-promotion-coupon-engine
 * Precision: DECIMAL(18, 4) and 2-decimal currency minor units using decimal.js - ZERO floating-point math.
 * @module modules/promotions/utils/promotion-math
 */

import { Decimal } from 'decimal.js'

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP })

export const PROMO_ZERO = new Decimal(0)
export const PROMO_HUNDRED = new Decimal(100)

/**
 * Safely parse any numeric-like value to Decimal, defaulting to 0.
 */
export function toPromoDecimal(value: Decimal | string | number | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(0)
  }
  try {
    return new Decimal(value)
  } catch {
    return new Decimal(0)
  }
}

/**
 * Format Decimal to 4 decimal places string (matching DECIMAL(18, 4)).
 */
export function formatPromoDecimal4(value: Decimal | string | number): string {
  return toPromoDecimal(value).toFixed(4)
}

/**
 * Format Decimal to 2 decimal places string (currency display).
 */
export function formatPromoCurrency2(value: Decimal | string | number): string {
  return toPromoDecimal(value).toFixed(2)
}

/**
 * Calculate percentage discount capped at eligible amount and optional maxDiscountAmount.
 */
export function calculatePercentageDiscount(params: {
  eligibleAmount: Decimal | string | number
  discountPercent: Decimal | string | number
  maxDiscountAmount?: Decimal | string | number | null
}): Decimal {
  const eligible = Decimal.max(0, toPromoDecimal(params.eligibleAmount))
  const percent = toPromoDecimal(params.discountPercent)

  if (eligible.isZero() || percent.lessThanOrEqualTo(0)) {
    return new Decimal(0)
  }

  const effectivePercent = Decimal.min(percent, PROMO_HUNDRED)
  let discount = eligible.times(effectivePercent).dividedBy(PROMO_HUNDRED)
  discount = discount.toDecimalPlaces(4, Decimal.ROUND_HALF_UP)

  if (
    params.maxDiscountAmount !== null &&
    params.maxDiscountAmount !== undefined &&
    params.maxDiscountAmount !== ''
  ) {
    const cap = Decimal.max(0, toPromoDecimal(params.maxDiscountAmount))
    discount = Decimal.min(discount, cap)
  }

  return Decimal.min(discount, eligible)
}

/**
 * Calculate fixed amount discount (per item, per unit quantity, or per order)
 * strictly capped at eligibleAmount and optional maxDiscountAmount.
 */
export function calculateFixedAmountDiscount(params: {
  eligibleAmount: Decimal | string | number
  discountAmount: Decimal | string | number
  quantity?: Decimal | string | number
  perUnit?: boolean
  maxDiscountAmount?: Decimal | string | number | null
}): Decimal {
  const eligible = Decimal.max(0, toPromoDecimal(params.eligibleAmount))
  const rawFixed = Decimal.max(0, toPromoDecimal(params.discountAmount))

  if (eligible.isZero() || rawFixed.isZero()) {
    return new Decimal(0)
  }

  let discount = params.perUnit
    ? rawFixed.times(Decimal.max(0, toPromoDecimal(params.quantity ?? 1)))
    : rawFixed

  discount = discount.toDecimalPlaces(4, Decimal.ROUND_HALF_UP)

  if (
    params.maxDiscountAmount !== null &&
    params.maxDiscountAmount !== undefined &&
    params.maxDiscountAmount !== ''
  ) {
    const cap = Decimal.max(0, toPromoDecimal(params.maxDiscountAmount))
    discount = Decimal.min(discount, cap)
  }

  return Decimal.min(discount, eligible)
}

export interface VolumeTierInput {
  minQuantity: Decimal | string | number
  maxQuantity?: Decimal | string | number | null
  discountPercent?: Decimal | string | number | null
  discountAmount?: Decimal | string | number | null
  fixedUnitPrice?: Decimal | string | number | null
}

/**
 * Validate volume tiers do not overlap and have valid min/max bounds.
 */
export function validateVolumeTiers(
  tiers: Array<{ minQuantity: string; maxQuantity?: string | null }>
): { isValid: boolean; error?: string } {
  if (!tiers || tiers.length === 0) {
    return { isValid: true }
  }

  const sorted = [...tiers].sort((a, b) =>
    toPromoDecimal(a.minQuantity).comparedTo(toPromoDecimal(b.minQuantity))
  )

  for (let i = 0; i < sorted.length; i++) {
    const min = toPromoDecimal(sorted[i].minQuantity)
    if (min.lessThanOrEqualTo(0)) {
      return {
        isValid: false,
        error: `Tier ${i + 1} minimum quantity must be greater than zero`,
      }
    }

    const rawMax = sorted[i].maxQuantity
    if (rawMax !== null && rawMax !== undefined && rawMax !== '') {
      const max = toPromoDecimal(rawMax)
      if (max.lessThanOrEqualTo(min)) {
        return {
          isValid: false,
          error: `Tier ${i + 1} maximum quantity (${max.toString()}) must be greater than minimum (${min.toString()})`,
        }
      }
      if (i + 1 < sorted.length) {
        const nextMin = toPromoDecimal(sorted[i + 1].minQuantity)
        if (nextMin.lessThan(max)) {
          return {
            isValid: false,
            error: `Overlapping quantity tiers: Tier ${i + 1} max (${max.toString()}) overlaps Tier ${i + 2} min (${nextMin.toString()})`,
          }
        }
      }
    } else if (i !== sorted.length - 1) {
      return {
        isValid: false,
        error: 'Only the final volume tier may have an unbounded maximum quantity',
      }
    }
  }

  return { isValid: true }
}

/**
 * Match the qualifying volume tier for a given quantity [min, max).
 */
export function selectMatchingVolumeTier<T extends VolumeTierInput>(
  tiers: T[],
  quantity: Decimal | string | number
): T | null {
  const qty = toPromoDecimal(quantity)
  if (qty.lessThanOrEqualTo(0) || !tiers || tiers.length === 0) {
    return null
  }

  const sorted = [...tiers].sort((a, b) =>
    toPromoDecimal(b.minQuantity).comparedTo(toPromoDecimal(a.minQuantity))
  )

  for (const tier of sorted) {
    const min = toPromoDecimal(tier.minQuantity)
    if (qty.lessThan(min)) continue
    if (tier.maxQuantity !== null && tier.maxQuantity !== undefined && tier.maxQuantity !== '') {
      const max = toPromoDecimal(tier.maxQuantity)
      if (qty.greaterThanOrEqualTo(max)) continue
    }
    return tier
  }

  return null
}

export interface ProportionalAllocationLineInput {
  lineKey: string
  eligibleAmount: Decimal | string | number
}

export interface ProportionalAllocationLineResult {
  lineKey: string
  allocatedAmount: Decimal
}

/**
 * Allocate a total discount proportionally across eligible lines using exact decimal math
 * and deterministic largest-remainder cent/sub-unit reconciliation.
 * Guarantees:
 *   SUM(allocatedAmount) === min(totalDiscount, SUM(eligibleAmount))
 *   allocatedAmount_i <= eligibleAmount_i
 *   allocatedAmount_i >= 0
 */
export function allocateProportionalDiscount(params: {
  totalDiscount: Decimal | string | number
  lines: ProportionalAllocationLineInput[]
  decimalPlaces?: number
}): ProportionalAllocationLineResult[] {
  const scale = params.decimalPlaces ?? 2
  const quantum = new Decimal(10).pow(-scale)

  const eligibleLines = params.lines.map((l) => ({
    lineKey: l.lineKey,
    eligible: Decimal.max(0, toPromoDecimal(l.eligibleAmount)),
  }))

  const totalEligible = eligibleLines.reduce(
    (sum, l) => sum.plus(l.eligible),
    new Decimal(0)
  )

  const targetTotal = Decimal.min(
    Decimal.max(0, toPromoDecimal(params.totalDiscount)).toDecimalPlaces(scale, Decimal.ROUND_HALF_UP),
    totalEligible.toDecimalPlaces(scale, Decimal.ROUND_HALF_UP)
  )

  if (totalEligible.isZero() || targetTotal.isZero() || eligibleLines.length === 0) {
    return eligibleLines.map((l) => ({
      lineKey: l.lineKey,
      allocatedAmount: new Decimal(0),
    }))
  }

  // First pass: floor shares to `scale` decimal places and record remainders
  const working = eligibleLines.map((l, index) => {
    if (l.eligible.isZero()) {
      return {
        index,
        lineKey: l.lineKey,
        eligible: l.eligible,
        floored: new Decimal(0),
        remainder: new Decimal(0),
      }
    }
    const exactShare = targetTotal.times(l.eligible).dividedBy(totalEligible)
    const floored = Decimal.min(
      l.eligible,
      exactShare.toDecimalPlaces(scale, Decimal.ROUND_DOWN)
    )
    const remainder = exactShare.minus(floored)
    return {
      index,
      lineKey: l.lineKey,
      eligible: l.eligible,
      floored,
      remainder,
    }
  })

  const allocatedSum = working.reduce((sum, w) => sum.plus(w.floored), new Decimal(0))
  let remainingDiff = targetTotal.minus(allocatedSum)

  // Deterministic largest-remainder order (highest remainder first, then larger eligible amount, then original index)
  const sortedIndices = [...working].sort((a, b) => {
    const remCmp = b.remainder.comparedTo(a.remainder)
    if (remCmp !== 0) return remCmp
    const eligCmp = b.eligible.comparedTo(a.eligible)
    if (eligCmp !== 0) return eligCmp
    return a.index - b.index
  })

  for (const item of sortedIndices) {
    if (remainingDiff.lessThanOrEqualTo(0)) break
    const headroom = item.eligible.minus(item.floored)
    if (headroom.greaterThanOrEqualTo(quantum)) {
      const step = Decimal.min(quantum, remainingDiff, headroom)
      item.floored = item.floored.plus(step)
      remainingDiff = remainingDiff.minus(step)
    }
  }

  // Edge case: if targetTotal had sub-quantum precision beyond quantum steps, distribute residual
  if (remainingDiff.greaterThan(0)) {
    for (const item of sortedIndices) {
      if (remainingDiff.lessThanOrEqualTo(0)) break
      const headroom = item.eligible.minus(item.floored)
      if (headroom.greaterThan(0)) {
        const add = Decimal.min(headroom, remainingDiff)
        item.floored = item.floored.plus(add)
        remainingDiff = remainingDiff.minus(add)
      }
    }
  }

  return working.map((w) => ({
    lineKey: w.lineKey,
    allocatedAmount: w.floored.toDecimalPlaces(4, Decimal.ROUND_HALF_UP),
  }))
}

