/**
 * Numeric Calculation Helpers for Inventory Balance Transfers
 * Uses decimal.js with DECIMAL(18, 4) precision — zero floating-point arithmetic.
 * Feature: 011-inventory-transfers (T004)
 */

import Decimal from 'decimal.js';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export function toTransferDecimal(value: string | number | Decimal | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(0);
  }
  return new Decimal(value.toString());
}

export function formatQty4(value: string | number | Decimal | null | undefined): string {
  return toTransferDecimal(value).toFixed(4);
}

export function formatCost4(value: string | number | Decimal | null | undefined): string {
  return toTransferDecimal(value).toFixed(4);
}

/**
 * Available stock formula: Available = max(0, On Hand - Reserved)
 */
export function calculateAvailableStock(
  onHand: string | number | Decimal,
  reserved: string | number | Decimal
): string {
  const oh = toTransferDecimal(onHand);
  const res = toTransferDecimal(reserved);
  return Decimal.max(0, oh.minus(res)).toFixed(4);
}

/**
 * Remaining unfulfilled approved balance on a transfer item:
 * Remaining = max(0, Approved - Dispatched - Cancelled)
 */
export function calculateRemainingToDispatch(params: {
  quantityApproved: string | number | Decimal;
  quantityDispatched: string | number | Decimal;
  quantityCancelled?: string | number | Decimal;
}): string {
  const approved = toTransferDecimal(params.quantityApproved);
  const dispatched = toTransferDecimal(params.quantityDispatched);
  const cancelled = toTransferDecimal(params.quantityCancelled ?? 0);
  return Decimal.max(0, approved.minus(dispatched).minus(cancelled)).toFixed(4);
}

/**
 * Remaining in-transit quantity formula (FR-033):
 * Remaining In-Transit = max(0, Dispatched - ReceivedGood - ReceivedDamaged - ReconciledLoss)
 */
export function calculateRemainingInTransit(params: {
  quantityDispatched: string | number | Decimal;
  quantityReceivedGood: string | number | Decimal;
  quantityReceivedDamaged: string | number | Decimal;
  quantityReconciledLoss?: string | number | Decimal;
}): string {
  const dispatched = toTransferDecimal(params.quantityDispatched);
  const good = toTransferDecimal(params.quantityReceivedGood);
  const damaged = toTransferDecimal(params.quantityReceivedDamaged);
  const loss = toTransferDecimal(params.quantityReconciledLoss ?? 0);
  return Decimal.max(0, dispatched.minus(good).minus(damaged).minus(loss)).toFixed(4);
}

export const calculateOutstandingInTransit = calculateRemainingInTransit;

/**
 * Convert quantity between UOMs using factorToBase
 */
export function convertTransferUomQuantity(
  quantity: string | number | Decimal,
  conversionFactor: string | number | Decimal
): string {
  const qty = toTransferDecimal(quantity);
  const factor = toTransferDecimal(conversionFactor);
  if (factor.lte(0)) {
    throw new Error('UOM conversion factor must be strictly positive.');
  }
  return qty.mul(factor).toFixed(4);
}

/**
 * Calculate line total valuation: quantity * unitCost
 */
export function calculateLineValuation(
  quantity: string | number | Decimal,
  unitCost: string | number | Decimal | null | undefined
): string {
  const qty = toTransferDecimal(quantity);
  const cost = toTransferDecimal(unitCost ?? 0);
  return qty.mul(cost).toFixed(4);
}
