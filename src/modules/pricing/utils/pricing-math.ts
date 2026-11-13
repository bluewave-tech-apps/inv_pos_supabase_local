/**
 * Pricing Engine Math & Numeric Calculations Helper
 * Feature: 012-price-list-engine
 * Precision: DECIMAL(18, 4) using decimal.js - ZERO floating-point arithmetic.
 * @module modules/pricing/utils/pricing-math
 */

import { Decimal } from 'decimal.js'

// Configure Decimal for financial precision
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP })

export const DECIMAL_ZERO = new Decimal(0)
export const DECIMAL_HUNDRED = new Decimal(100)

/**
 * Format Decimal or string to 4 decimal places string
 */
export function formatDecimal4(value: Decimal | string | number): string {
  const d = new Decimal(value)
  return d.toFixed(4)
}

/**
 * Format Decimal or string to 2 decimal places for financial display
 */
export function formatCurrency2(value: Decimal | string | number): string {
  const d = new Decimal(value)
  return d.toFixed(2)
}

/**
 * Safely parse a value into a Decimal, defaulting to 0 on null/empty/invalid
 */
export function toDecimal(value: Decimal | string | number | null | undefined): Decimal {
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
 * Check if quantity matches a quantity tier range [min, max)
 * Min is inclusive (>= min), Max is exclusive (< max). If max is null/undefined, it is infinite.
 */
export function isQuantityInTier(
  quantity: Decimal | string | number,
  minQuantity: Decimal | string | number,
  maxQuantity?: Decimal | string | number | null
): boolean {
  const qty = toDecimal(quantity)
  const min = toDecimal(minQuantity)

  if (qty.lessThan(min)) {
    return false
  }

  if (maxQuantity !== null && maxQuantity !== undefined && maxQuantity !== '') {
    const max = toDecimal(maxQuantity)
    if (qty.greaterThanOrEqualTo(max)) {
      return false
    }
  }

  return true
}

/**
 * Validate that a list of tiers are strictly continuous and non-overlapping:
 * - Each min must be greater than 0
 * - If max is present, max must be > min
 * - Each tier i+1 must start at or after tier i's max (continuous: min[i+1] == max[i])
 * - Only the last tier may have max == null (infinity)
 */
export function validateQuantityTiersContinuity(
  tiers: Array<{ minQuantity: string; maxQuantity?: string | null }>
): { isValid: boolean; error?: string } {
  if (!tiers || tiers.length === 0) {
    return { isValid: true }
  }

  // Sort tiers by minQuantity ascending
  const sorted = [...tiers].sort((a, b) => {
    return toDecimal(a.minQuantity).comparedTo(toDecimal(b.minQuantity))
  })

  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i]
    const min = toDecimal(current.minQuantity)

    if (min.lessThanOrEqualTo(0)) {
      return {
        isValid: false,
        error: `Tier ${i + 1} minimum quantity (${min.toString()}) must be greater than zero`,
      }
    }

    if (current.maxQuantity !== null && current.maxQuantity !== undefined && current.maxQuantity !== '') {
      const max = toDecimal(current.maxQuantity)
      if (max.lessThanOrEqualTo(min)) {
        return {
          isValid: false,
          error: `Tier ${i + 1} maximum quantity (${max.toString()}) must be strictly greater than minimum (${min.toString()})`,
        }
      }

      // Check overlap or gap with next tier if one exists
      if (i + 1 < sorted.length) {
        const nextMin = toDecimal(sorted[i + 1].minQuantity)
        if (nextMin.lessThan(max)) {
          return {
            isValid: false,
            error: `Tier ${i + 1} and Tier ${i + 2} overlap: max (${max.toString()}) is greater than next min (${nextMin.toString()})`,
          }
        }
      }
    } else {
      // Current max is infinity: must be the last tier!
      if (i !== sorted.length - 1) {
        return {
          isValid: false,
          error: `Only the final tier may have an unbounded maximum quantity (infinity)`,
        }
      }
    }
  }

  return { isValid: true }
}

/**
 * Calculate line total: unitPrice * quantity
 */
export function calculateLineTotal(
  unitPrice: Decimal | string | number,
  quantity: Decimal | string | number
): string {
  const price = toDecimal(unitPrice)
  const qty = toDecimal(quantity)
  return formatDecimal4(price.times(qty))
}

/**
 * Calculate price variance between old and new price
 */
export function calculateVariance(
  oldVal: Decimal | string | number,
  newVal: Decimal | string | number
): { diff: string; percentage: string; isIncrease: boolean; isDecrease: boolean } {
  const oldDec = toDecimal(oldVal)
  const newDec = toDecimal(newVal)
  const diffDec = newDec.minus(oldDec)

  let percentage = '0.00'
  if (!oldDec.isZero()) {
    percentage = diffDec.dividedBy(oldDec).times(100).toFixed(2)
  }

  return {
    diff: formatDecimal4(diffDec),
    percentage,
    isIncrease: diffDec.greaterThan(0),
    isDecrease: diffDec.lessThan(0),
  }
}

/**
 * Calculate Suggested Selling Price from Cost and Target Profit Margin %
 * Formula: Price = Cost / (1 - (Margin / 100))
 * Margin cannot be >= 100%
 */
export function calculatePriceFromMargin(
  cost: Decimal | string | number,
  targetMarginPercent: Decimal | string | number
): { price: string; error?: string } {
  const c = toDecimal(cost)
  const margin = toDecimal(targetMarginPercent)

  if (c.lessThanOrEqualTo(0)) {
    return { price: '0.0000', error: 'Cost must be positive' }
  }

  if (margin.greaterThanOrEqualTo(100)) {
    return { price: '0.0000', error: 'Margin percentage must be strictly less than 100%' }
  }

  if (margin.lessThan(0)) {
    return { price: '0.0000', error: 'Margin percentage cannot be negative' }
  }

  const factor = new Decimal(1).minus(margin.dividedBy(100))
  const suggestedPrice = c.dividedBy(factor)

  return { price: formatDecimal4(suggestedPrice) }
}

/**
 * Calculate Suggested Selling Price from Cost and Target Markup %
 * Formula: Price = Cost * (1 + (Markup / 100))
 */
export function calculatePriceFromMarkup(
  cost: Decimal | string | number,
  targetMarkupPercent: Decimal | string | number
): { price: string; error?: string } {
  const c = toDecimal(cost)
  const markup = toDecimal(targetMarkupPercent)

  if (c.lessThanOrEqualTo(0)) {
    return { price: '0.0000', error: 'Cost must be positive' }
  }

  if (markup.lessThan(0)) {
    return { price: '0.0000', error: 'Markup percentage cannot be negative' }
  }

  const factor = new Decimal(1).plus(markup.dividedBy(100))
  const suggestedPrice = c.times(factor)

  return { price: formatDecimal4(suggestedPrice) }
}

export const PricingMath = {
  toDecimal,
  formatDecimal4,
  formatCurrency2,
  isQuantityInTier,
  validateQuantityTiersContinuity,
  calculateLineTotal,
  calculateVariance,
  calculatePriceFromMargin,
  calculatePriceFromMarkup,
  calculateMarginPrice: (cost: Decimal | string | number, marginPercent: Decimal | string | number) => {
    const res = calculatePriceFromMargin(cost, marginPercent)
    if (res.error) throw new Error(res.error)
    return new Decimal(res.price)
  },
  calculateMarkupPrice: (cost: Decimal | string | number, markupPercent: Decimal | string | number) => {
    const res = calculatePriceFromMarkup(cost, markupPercent)
    if (res.error) throw new Error(res.error)
    return new Decimal(res.price)
  },
}
