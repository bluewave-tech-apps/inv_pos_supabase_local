/**
 * Fixed-point Decimal.js Arithmetic Utilities for Sales Operations
 * Feature: 016-sales-management
 */

import Decimal from 'decimal.js';

export function toDecimal(value: string | number | Decimal | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(0);
  }
  return new Decimal(value);
}

export function roundDecimal4(value: string | number | Decimal): string {
  return toDecimal(value).toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toFixed(4);
}

export function roundDecimal2(value: string | number | Decimal): string {
  return toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function preventNegative(value: string | number | Decimal): Decimal {
  const d = toDecimal(value);
  return d.isNegative() ? new Decimal(0) : d;
}

export interface LineCalcInput {
  quantity: string | number | Decimal;
  unitPrice: string | number | Decimal;
  discountAmount?: string | number | Decimal;
  discountPercent?: string | number | Decimal;
  taxRate?: string | number | Decimal;
}

export interface LineCalcOutput {
  grossAmount: string;
  discountAmount: string;
  taxableAmount: string;
  taxAmount: string;
  lineTotal: string;
}

export function calculateSalesLineTotals(input: LineCalcInput): LineCalcOutput {
  const qty = preventNegative(input.quantity);
  const price = preventNegative(input.unitPrice);
  const gross = qty.times(price);

  let discount = preventNegative(input.discountAmount ?? 0);
  if (discount.isZero() && input.discountPercent) {
    const pct = preventNegative(input.discountPercent);
    discount = gross.times(pct).div(100);
  }
  if (discount.greaterThan(gross)) {
    discount = gross;
  }

  const taxable = preventNegative(gross.minus(discount));
  const taxRate = preventNegative(input.taxRate ?? 0);
  const tax = taxable.times(taxRate).div(100);
  const total = taxable.plus(tax);

  return {
    grossAmount: roundDecimal4(gross),
    discountAmount: roundDecimal4(discount),
    taxableAmount: roundDecimal4(taxable),
    taxAmount: roundDecimal4(tax),
    lineTotal: roundDecimal4(total),
  };
}

export function calculateDocumentSummary(lines: LineCalcOutput[]): {
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  grandTotal: string;
} {
  let subtotal = new Decimal(0);
  let discountTotal = new Decimal(0);
  let taxTotal = new Decimal(0);
  let grandTotal = new Decimal(0);

  for (const line of lines) {
    subtotal = subtotal.plus(line.grossAmount);
    discountTotal = discountTotal.plus(line.discountAmount);
    taxTotal = taxTotal.plus(line.taxAmount);
    grandTotal = grandTotal.plus(line.lineTotal);
  }

  return {
    subtotal: roundDecimal4(subtotal),
    discountTotal: roundDecimal4(discountTotal),
    taxTotal: roundDecimal4(taxTotal),
    grandTotal: roundDecimal4(grandTotal),
  };
}
