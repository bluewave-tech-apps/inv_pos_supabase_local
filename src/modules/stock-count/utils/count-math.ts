/**
 * Numeric Calculation Helpers for Stock Count & Stocktaking Management
 * Uses decimal.js with DECIMAL(18, 4) precision — zero floating-point arithmetic.
 * Feature: 019-stock-count-management (T003)
 */

import Decimal from 'decimal.js';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export function toCountDecimal(value: string | number | Decimal | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') {
    return new Decimal(0);
  }
  return new Decimal(value.toString());
}

export function formatQty4(value: string | number | Decimal | null | undefined): string {
  return toCountDecimal(value).toFixed(4);
}

export function formatCost4(value: string | number | Decimal | null | undefined): string {
  return toCountDecimal(value).toFixed(4);
}

export function formatPercent2(value: string | number | Decimal | null | undefined): string {
  return toCountDecimal(value).toFixed(2);
}

/**
 * Expected quantity formula:
 * Expected = Snapshot Quantity + Net Movements (QuantityIn - QuantityOut)
 */
export function calculateExpectedQuantity(
  snapshotQuantity: string | number | Decimal,
  subsequentMovements: string | number | Decimal = 0
): string {
  const snapshot = toCountDecimal(snapshotQuantity);
  const movements = toCountDecimal(subsequentMovements);
  return snapshot.plus(movements).toFixed(4);
}

/**
 * Variance quantity formula:
 * Variance = Physical Quantity - Expected Quantity
 * Positive = Surplus, Negative = Shortage
 */
export function calculateVarianceQuantity(
  physicalQuantity: string | number | Decimal,
  expectedQuantity: string | number | Decimal
): string {
  const physical = toCountDecimal(physicalQuantity);
  const expected = toCountDecimal(expectedQuantity);
  return physical.minus(expected).toFixed(4);
}

/**
 * Variance percentage formula:
 * If expected == 0: if variance == 0 -> 0%, else 100%
 * Else: (|Variance| / |Expected|) * 100
 */
export function calculateVariancePercentage(
  varianceQuantity: string | number | Decimal,
  expectedQuantity: string | number | Decimal
): string {
  const variance = toCountDecimal(varianceQuantity).abs();
  const expected = toCountDecimal(expectedQuantity).abs();

  if (expected.isZero()) {
    return variance.isZero() ? '0.00' : '100.00';
  }

  return variance.dividedBy(expected).times(100).toFixed(2);
}

/**
 * Variance financial value formula:
 * Variance Value = Variance Quantity * Unit Cost
 */
export function calculateVarianceValue(
  varianceQuantity: string | number | Decimal,
  unitCost: string | number | Decimal | null | undefined
): string {
  const variance = toCountDecimal(varianceQuantity);
  const cost = toCountDecimal(unitCost ?? 0);
  return variance.times(cost).toFixed(4);
}

/**
 * Evaluate if discrepancy exceeds recount thresholds
 */
export function shouldTriggerRecount(params: {
  varianceQuantity: string | number | Decimal;
  variancePercentage: string | number | Decimal;
  varianceValue: string | number | Decimal;
  thresholdQty?: string | number | Decimal | null;
  thresholdPct?: string | number | Decimal | null;
  thresholdVal?: string | number | Decimal | null;
}): boolean {
  const absQty = toCountDecimal(params.varianceQuantity).abs();
  const absPct = toCountDecimal(params.variancePercentage).abs();
  const absVal = toCountDecimal(params.varianceValue).abs();

  if (params.thresholdQty !== null && params.thresholdQty !== undefined && params.thresholdQty !== '') {
    const tQty = toCountDecimal(params.thresholdQty);
    if (tQty.gt(0) && absQty.gte(tQty)) {
      return true;
    }
  }

  if (params.thresholdPct !== null && params.thresholdPct !== undefined && params.thresholdPct !== '') {
    const tPct = toCountDecimal(params.thresholdPct);
    if (tPct.gt(0) && absPct.gte(tPct)) {
      return true;
    }
  }

  if (params.thresholdVal !== null && params.thresholdVal !== undefined && params.thresholdVal !== '') {
    const tVal = toCountDecimal(params.thresholdVal);
    if (tVal.gt(0) && absVal.gte(tVal)) {
      return true;
    }
  }

  return false;
}

/**
 * Calculate Inventory Accuracy Rate (IRA):
 * IRA = (Exact Match Items / Total Items Checked) * 100
 */
export function calculateInventoryAccuracyRate(
  exactMatchItemsCount: number,
  totalItemsChecked: number
): string {
  if (totalItemsChecked <= 0) {
    return '100.00';
  }
  const match = new Decimal(exactMatchItemsCount);
  const total = new Decimal(totalItemsChecked);
  return match.dividedBy(total).times(100).toFixed(2);
}
