/**
 * Client-safe Financial & Unit Conversion Calculations for Purchasing
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/utils/purchasing-calculations
 */

import Decimal from 'decimal.js';
import type {
  PurchaseOrderLineCalculationResult,
  PurchaseOrderTotalsCalculationResult,
} from '../types/purchasing.types';

export function calculateLineFinancials(input: {
  orderedQuantity: string;
  unitPrice: string;
  conversionFactor?: string;
  discountType?: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;
  discountValue?: string;
  taxRatePercent?: string;
}): PurchaseOrderLineCalculationResult {
  const qty = new Decimal(input.orderedQuantity || '0');
  const price = new Decimal(input.unitPrice || '0');
  const factor = new Decimal(input.conversionFactor || '1.000000');
  const discVal = new Decimal(input.discountValue || '0');
  const taxRate = new Decimal(input.taxRatePercent || '0');

  // 1. Base UOM quantity
  const orderedBaseQuantity = qty.times(factor);

  // 2. Gross Amount
  const grossAmount = qty.times(price);

  // 3. Discount Amount
  let discountAmount = new Decimal(0);
  if (input.discountType === 'PERCENTAGE') {
    discountAmount = grossAmount.times(discVal.dividedBy(100));
  } else if (input.discountType === 'FIXED_AMOUNT') {
    discountAmount = Decimal.min(discVal, grossAmount);
  }

  // 4. Taxable Amount (Gross minus Discount)
  const taxableAmount = grossAmount.minus(discountAmount);

  // 5. Tax Amount (e.g., 14% Egyptian VAT)
  const taxAmount = taxableAmount.times(taxRate.dividedBy(100));

  // 6. Net Line Total
  const lineTotal = taxableAmount.plus(taxAmount);

  return {
    orderedQuantity: qty.toFixed(4),
    orderedBaseQuantity: orderedBaseQuantity.toFixed(4),
    unitPrice: price.toFixed(4),
    conversionFactor: factor.toFixed(6),
    grossAmount: grossAmount.toFixed(4),
    discountAmount: discountAmount.toFixed(4),
    taxableAmount: taxableAmount.toFixed(4),
    taxAmount: taxAmount.toFixed(4),
    lineTotal: lineTotal.toFixed(4),
  };
}

export function calculateOrderTotals(
  lines: Array<{
    grossAmount: string;
    discountAmount: string;
    taxAmount: string;
    lineTotal: string;
  }>
): PurchaseOrderTotalsCalculationResult {
  let subtotal = new Decimal(0);
  let discountAmount = new Decimal(0);
  let taxAmount = new Decimal(0);
  let grandTotal = new Decimal(0);

  for (const line of lines) {
    subtotal = subtotal.plus(line.grossAmount);
    discountAmount = discountAmount.plus(line.discountAmount);
    taxAmount = taxAmount.plus(line.taxAmount);
    grandTotal = grandTotal.plus(line.lineTotal);
  }

  return {
    subtotal: subtotal.toFixed(4),
    discountAmount: discountAmount.toFixed(4),
    taxAmount: taxAmount.toFixed(4),
    grandTotal: grandTotal.toFixed(4),
  };
}

export function calculateBaseQuantity(input: {
  receivedQuantity: string;
  conversionFactorSnapshot: string;
}): string {
  const qty = new Decimal(input.receivedQuantity || '0');
  const factor = new Decimal(input.conversionFactorSnapshot || '1.000000');
  return qty.times(factor).toFixed(4);
}

