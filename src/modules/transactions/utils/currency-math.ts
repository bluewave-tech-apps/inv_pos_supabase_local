/**
 * Numeric Precision Helper (Decimal.js Wrappers)
 * Enforces zero floating-point arithmetic across all financial and inventory calculations
 * Feature: 010-transactions-management (T004)
 * @module modules/transactions/utils/currency-math
 */

import Decimal from 'decimal.js';
import type {
  DocumentTotalsCalculation,
  LineFinancialCalculation,
} from '../types/transactions.types';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export function toDecimal(value: string | number | Decimal | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(0);
  }
  return new Decimal(value);
}

export function formatDecimal4(value: string | number | Decimal | null | undefined): string {
  return toDecimal(value).toFixed(4);
}

export function formatDecimal2(value: string | number | Decimal | null | undefined): string {
  return toDecimal(value).toFixed(2);
}

export function formatRate6(value: string | number | Decimal | null | undefined): string {
  return toDecimal(value || '1').toFixed(6);
}

export function addAmounts(...values: Array<string | number | Decimal | null | undefined>): string {
  let sum = new Decimal(0);
  for (const val of values) {
    sum = sum.plus(toDecimal(val));
  }
  return sum.toFixed(4);
}

export function subtractAmounts(
  minuend: string | number | Decimal,
  subtrahend: string | number | Decimal
): string {
  return toDecimal(minuend).minus(toDecimal(subtrahend)).toFixed(4);
}

export function multiplyAmounts(
  a: string | number | Decimal,
  b: string | number | Decimal
): string {
  return toDecimal(a).times(toDecimal(b)).toFixed(4);
}

export function divideAmounts(
  dividend: string | number | Decimal,
  divisor: string | number | Decimal
): string {
  const div = toDecimal(divisor);
  if (div.isZero()) {
    throw new Error('Division by zero in financial calculation');
  }
  return toDecimal(dividend).dividedBy(div).toFixed(4);
}

export function isGreaterThan(
  a: string | number | Decimal,
  b: string | number | Decimal
): boolean {
  return toDecimal(a).greaterThan(toDecimal(b));
}

export function isGreaterThanOrEqual(
  a: string | number | Decimal,
  b: string | number | Decimal
): boolean {
  return toDecimal(a).greaterThanOrEqualTo(toDecimal(b));
}

export function isLessThan(
  a: string | number | Decimal,
  b: string | number | Decimal
): boolean {
  return toDecimal(a).lessThan(toDecimal(b));
}

export function isNegativeAmount(value: string | number | Decimal): boolean {
  return toDecimal(value).isNegative();
}

export function isZeroAmount(value: string | number | Decimal): boolean {
  return toDecimal(value).isZero();
}

export function isEqualAmount(
  a: string | number | Decimal,
  b: string | number | Decimal
): boolean {
  return toDecimal(a).equals(toDecimal(b));
}

/**
 * Calculate line-level financials without floating-point drift
 */
export function calculateTransactionLine(input: {
  quantity: string | number;
  unitPrice: string | number;
  discountPercent?: string | number;
  discountAmount?: string | number;
  taxRatePercent?: string | number;
  taxAmount?: string | number;
}): LineFinancialCalculation {
  const qty = toDecimal(input.quantity);
  const price = toDecimal(input.unitPrice);
  const gross = qty.times(price);

  let discount = new Decimal(0);
  if (input.discountAmount !== undefined && toDecimal(input.discountAmount).greaterThan(0)) {
    discount = Decimal.min(toDecimal(input.discountAmount), gross);
  } else if (input.discountPercent !== undefined && toDecimal(input.discountPercent).greaterThan(0)) {
    discount = gross.times(toDecimal(input.discountPercent).dividedBy(100));
  }

  const taxable = Decimal.max(new Decimal(0), gross.minus(discount));

  let tax = new Decimal(0);
  if (input.taxAmount !== undefined && toDecimal(input.taxAmount).greaterThan(0)) {
    tax = toDecimal(input.taxAmount);
  } else if (input.taxRatePercent !== undefined && toDecimal(input.taxRatePercent).greaterThan(0)) {
    tax = taxable.times(toDecimal(input.taxRatePercent).dividedBy(100));
  }

  const lineTotal = taxable.plus(tax);

  return {
    quantity: qty.toFixed(4),
    unitPrice: price.toFixed(4),
    grossAmount: gross.toFixed(4),
    discountAmount: discount.toFixed(4),
    taxableAmount: taxable.toFixed(4),
    taxAmount: tax.toFixed(4),
    lineTotal: lineTotal.toFixed(4),
  };
}

/**
 * Aggregate line calculations into document header totals
 */
export function calculateDocumentTotals(
  lines: Array<{
    grossAmount?: string | number;
    quantity?: string | number;
    unitPrice?: string | number;
    discountAmount?: string | number;
    taxAmount?: string | number;
    lineTotal?: string | number;
  }>
): DocumentTotalsCalculation {
  let subtotal = new Decimal(0);
  let discountTotal = new Decimal(0);
  let taxTotal = new Decimal(0);
  let grandTotal = new Decimal(0);

  for (const line of lines) {
    const gross =
      line.grossAmount !== undefined
        ? toDecimal(line.grossAmount)
        : toDecimal(line.quantity).times(toDecimal(line.unitPrice));
    const disc = toDecimal(line.discountAmount);
    const tax = toDecimal(line.taxAmount);
    const total =
      line.lineTotal !== undefined
        ? toDecimal(line.lineTotal)
        : gross.minus(disc).plus(tax);

    subtotal = subtotal.plus(gross);
    discountTotal = discountTotal.plus(disc);
    taxTotal = taxTotal.plus(tax);
    grandTotal = grandTotal.plus(total);
  }

  return {
    subtotal: subtotal.toFixed(4),
    discountTotal: discountTotal.toFixed(4),
    taxTotal: taxTotal.toFixed(4),
    grandTotal: grandTotal.toFixed(4),
  };
}

/**
 * Calculate cash variance: Actual Cash - Expected Cash
 * Negative indicates shortage, Positive indicates overage
 */
export function calculateCashVariance(
  actualCash: string | number,
  expectedCash: string | number
): string {
  return toDecimal(actualCash).minus(toDecimal(expectedCash)).toFixed(4);
}

/**
 * Calculate total cash from denomination counts (e.g. { "100": 5, "50": 2, "0.25": 4 })
 */
export function calculateDenominationsTotal(
  denominations: Record<string, number>
): string {
  let total = new Decimal(0);
  for (const [denom, count] of Object.entries(denominations)) {
    const dVal = toDecimal(denom);
    const cVal = toDecimal(count);
    if (dVal.greaterThan(0) && cVal.greaterThan(0)) {
      total = total.plus(dVal.times(cVal));
    }
  }
  return total.toFixed(4);
}

/**
 * Calculate net difference for product exchange: Replacement Total - Return Credit
 * Positive: Customer owes surplus; Negative: Customer receives refund/credit
 */
export function calculateExchangeNetDifference(
  replacementTotal: string | number,
  returnCredit: string | number
): string {
  return toDecimal(replacementTotal).minus(toDecimal(returnCredit)).toFixed(4);
}

/**
 * Pro-rate original invoice line refund using historical snapshot prices
 */
export function calculateHistoricalReturnLineRefund(input: {
  soldQuantity: string | number;
  originalUnitPrice: string | number;
  originalLineDiscount: string | number;
  originalLineTax: string | number;
  returnQuantity: string | number;
}): {
  originalUnitPrice: string;
  proRatedDiscount: string;
  proRatedTax: string;
  refundLineTotal: string;
} {
  const soldQty = toDecimal(input.soldQuantity);
  const retQty = toDecimal(input.returnQuantity);
  if (soldQty.lte(0)) {
    throw new Error('Sold quantity must be greater than zero');
  }
  if (retQty.gt(soldQty)) {
    throw new Error('Return quantity cannot exceed sold quantity');
  }

  const ratio = retQty.dividedBy(soldQty);
  const unitPrice = toDecimal(input.originalUnitPrice);
  const grossRefund = retQty.times(unitPrice);
  const proRatedDiscount = toDecimal(input.originalLineDiscount).times(ratio);
  const proRatedTax = toDecimal(input.originalLineTax).times(ratio);
  const refundLineTotal = grossRefund.minus(proRatedDiscount).plus(proRatedTax);

  return {
    originalUnitPrice: unitPrice.toFixed(4),
    proRatedDiscount: proRatedDiscount.toFixed(4),
    proRatedTax: proRatedTax.toFixed(4),
    refundLineTotal: refundLineTotal.toFixed(4),
  };
}

