import Decimal from 'decimal.js'

Decimal.set({
  precision: 20,
  rounding: Decimal.ROUND_HALF_UP,
})

export type MathInput = Decimal | number | string | null | undefined

export function toDecimal(value: MathInput, fallback = 0): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(fallback)
  }
  return new Decimal(value)
}

export function formatDecimal4(value: MathInput): string {
  return toDecimal(value).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4)
}

export function roundMoney(value: MathInput, decimals = 4): number {
  return toDecimal(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toNumber()
}

export function roundDisplayMoney(value: MathInput, decimals = 2): number {
  return toDecimal(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toNumber()
}

export interface ExpectedCashInput {
  openingFloat: MathInput
  cashSales: MathInput
  cashIn: MathInput
  cashRefunds: MathInput
  cashOut: MathInput
  adjustments?: MathInput
}

/**
 * Expected cash balance formula (Phase 1 T004 / US3):
 * openingFloat + cashSales + cashIn - cashRefunds - cashOut + adjustments
 */
export function calculateExpectedCash(input: ExpectedCashInput): Decimal {
  return toDecimal(input.openingFloat)
    .plus(toDecimal(input.cashSales))
    .plus(toDecimal(input.cashIn))
    .minus(toDecimal(input.cashRefunds))
    .minus(toDecimal(input.cashOut))
    .plus(toDecimal(input.adjustments))
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
}

/**
 * Variance formula: actualCash - expectedCash.
 * Positive => overage, Negative => shortage.
 */
export function calculateCashVariance(
  actualCash: MathInput,
  expectedCash: MathInput
): Decimal {
  return toDecimal(actualCash)
    .minus(toDecimal(expectedCash))
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
}

export function isVarianceWithinTolerance(
  actualCash: MathInput,
  expectedCash: MathInput,
  toleranceAmount: MathInput
): { variance: Decimal; absVariance: Decimal; withinTolerance: boolean } {
  const variance = calculateCashVariance(actualCash, expectedCash)
  const absVariance = variance.abs()
  const tolerance = toDecimal(toleranceAmount).abs()
  return {
    variance,
    absVariance,
    withinTolerance: absVariance.lte(tolerance),
  }
}

/**
 * Sums denomination counts where key is denomination face value (e.g. "100", "50", "0.25")
 * and value is integer count.
 */
export function calculateDenominationSum(
  breakdown: Record<string, number>
): Decimal {
  let total = new Decimal(0)
  for (const [denomination, count] of Object.entries(breakdown)) {
    const face = new Decimal(denomination)
    const qty = new Decimal(count)
    if (face.lt(0) || qty.lt(0) || !qty.isInteger()) {
      throw new Error(`Invalid denomination entry: ${denomination} -> ${count}`)
    }
    total = total.plus(face.times(qty))
  }
  return total.toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
}

export interface SplitPaymentSummaryInput {
  grandTotal: MathInput
  payments: Array<{
    paymentMethod: string
    amount: MathInput
    allowsChange?: boolean
  }>
}

export interface SplitPaymentSummary {
  grandTotal: Decimal
  totalTendered: Decimal
  cashTendered: Decimal
  nonCashTendered: Decimal
  changeDue: Decimal
  remainingBalance: Decimal
  appliedTotal: Decimal
  isSettled: boolean
}

/**
 * Reconciles split payments using deterministic rounding:
 * non-cash tenders apply strictly up to remaining balance,
 * while cash tenders can over-tender and yield changeDue.
 */
export function calculateSplitPaymentSummary(
  input: SplitPaymentSummaryInput
): SplitPaymentSummary {
  const grandTotal = toDecimal(input.grandTotal).toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
  let cashTendered = new Decimal(0)
  let nonCashTendered = new Decimal(0)

  for (const p of input.payments) {
    const amt = toDecimal(p.amount)
    if (amt.lte(0)) continue
    if (p.paymentMethod === 'CASH' || p.allowsChange === true) {
      cashTendered = cashTendered.plus(amt)
    } else {
      nonCashTendered = nonCashTendered.plus(amt)
    }
  }

  const totalTendered = cashTendered
    .plus(nonCashTendered)
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)

  const changeDue = totalTendered.gt(grandTotal)
    ? Decimal.min(cashTendered, totalTendered.minus(grandTotal)).toDecimalPlaces(
        4,
        Decimal.ROUND_HALF_UP
      )
    : new Decimal(0)

  const appliedTotal = totalTendered
    .minus(changeDue)
    .toDecimalPlaces(4, Decimal.ROUND_HALF_UP)

  const remainingBalance = grandTotal.gt(appliedTotal)
    ? grandTotal.minus(appliedTotal).toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
    : new Decimal(0)

  return {
    grandTotal,
    totalTendered,
    cashTendered: cashTendered.toDecimalPlaces(4, Decimal.ROUND_HALF_UP),
    nonCashTendered: nonCashTendered.toDecimalPlaces(4, Decimal.ROUND_HALF_UP),
    changeDue,
    remainingBalance,
    appliedTotal,
    isSettled: remainingBalance.lte(new Decimal('0.0001')),
  }
}

export function calculateDiscountAmountFromPercent(
  grossAmount: MathInput,
  discountPercent: MathInput
): Decimal {
  const gross = toDecimal(grossAmount)
  const pct = toDecimal(discountPercent)
  return gross.times(pct).div(100).toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
}

export function calculateEffectiveDiscountPercent(
  grossAmount: MathInput,
  discountAmount: MathInput
): Decimal {
  const gross = toDecimal(grossAmount)
  const disc = toDecimal(discountAmount)
  if (gross.lte(0)) return new Decimal(0)
  return disc.div(gross).times(100).toDecimalPlaces(4, Decimal.ROUND_HALF_UP)
}

/**
 * Resolves the tightest non-null discount cap among terminal, role/permission, and employee assignment.
 */
export function resolveEffectiveDiscountCap(
  caps: Array<MathInput>
): number | null {
  const valid = caps
    .filter((c): c is Decimal | number | string => c !== null && c !== undefined && c !== '')
    .map((c) => toDecimal(c))
    .filter((d) => d.gte(0))
  if (valid.length === 0) return null
  return Decimal.min(...valid).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber()
}
