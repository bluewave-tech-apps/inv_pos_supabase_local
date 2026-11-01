import Decimal from 'decimal.js'

// Configure global Decimal precision for foundation arithmetic (24 digits, standard financial half-up)
Decimal.set({
  precision: 28,
  rounding: Decimal.ROUND_HALF_UP,
  toExpNeg: -15,
  toExpPos: 28,
})

export { Decimal }

export type DecimalValue = string | number | Decimal

/**
 * Coerces value into a Decimal instance safely without IEEE-754 precision loss
 */
export function toDecimal(val: DecimalValue): Decimal {
  if (val instanceof Decimal) return val
  return new Decimal(typeof val === 'number' ? val.toString() : val)
}

/**
 * Standard unit conversion formula:
 * Target Quantity = (Source Quantity * Source Factor) / Target Factor
 */
export function convertUnitQuantity(
  quantity: DecimalValue,
  sourceFactorToBase: DecimalValue,
  targetFactorToBase: DecimalValue
): Decimal {
  const qty = toDecimal(quantity)
  const src = toDecimal(sourceFactorToBase)
  const tgt = toDecimal(targetFactorToBase)

  if (tgt.isZero()) {
    throw new Error('Target unit factor cannot be zero')
  }

  return qty.times(src).dividedBy(tgt)
}

/**
 * Standard currency conversion formula:
 * Target Amount = Source Amount * Exchange Rate
 * Where 1 unit of from_currency = rate units of to_currency
 */
export function convertCurrencyAmount(
  amount: DecimalValue,
  rate: DecimalValue
): Decimal {
  const amt = toDecimal(amount)
  const r = toDecimal(rate)

  if (r.isNegative() || r.isZero()) {
    throw new Error('Exchange rate must be strictly positive')
  }

  return amt.times(r)
}

/**
 * Standard percentage tax amount formula:
 * Tax Amount = Taxable Base * (Rate Percent / 100)
 */
export function calculateTaxAmount(
  taxableAmount: DecimalValue,
  ratePercentage: DecimalValue
): Decimal {
  const base = toDecimal(taxableAmount)
  const pct = toDecimal(ratePercentage)

  if (pct.isNegative()) {
    throw new Error('Tax rate cannot be negative')
  }

  return base.times(pct).dividedBy(100)
}

/**
 * Formats a Decimal to fixed decimal places with exact rounding
 */
export function formatDecimal(val: DecimalValue, decimalPlaces: number = 2): string {
  return toDecimal(val).toFixed(decimalPlaces)
}

