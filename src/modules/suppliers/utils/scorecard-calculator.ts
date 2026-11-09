/**
 * Supplier Performance Scorecard Mathematical Engine & Grade Mapper
 * Feature: 009-supplier-management (US8: T070)
 * Weighted Formula: On-Time 30%, Quality 30%, Fulfillment 20%, Price 10%, Lead-Time 10%
 * @module modules/suppliers/utils/scorecard-calculator
 */

import { Decimal } from 'decimal.js';

export const SCORECARD_WEIGHTS = {
  ON_TIME: new Decimal('0.30'),
  QUALITY: new Decimal('0.30'),
  FULFILLMENT: new Decimal('0.20'),
  PRICING: new Decimal('0.10'),
  LEAD_TIME: new Decimal('0.10'),
} as const;

export interface ScorecardRatesInput {
  onTimeDeliveryRate: number;
  qualityAcceptanceRate: number;
  orderFulfillmentRate: number;
  priceCompetitivenessRate: number;
  leadTimePerformanceRate: number;
}

/**
 * Calculates weighted composite scorecard rating from individual dimension percentages
 */
export function calculateCompositeScore(rates: ScorecardRatesInput): number {
  const onTime = new Decimal(rates.onTimeDeliveryRate || 0).times(SCORECARD_WEIGHTS.ON_TIME);
  const quality = new Decimal(rates.qualityAcceptanceRate || 0).times(SCORECARD_WEIGHTS.QUALITY);
  const fulfillment = new Decimal(rates.orderFulfillmentRate || 0).times(SCORECARD_WEIGHTS.FULFILLMENT);
  const pricing = new Decimal(rates.priceCompetitivenessRate || 0).times(SCORECARD_WEIGHTS.PRICING);
  const leadTime = new Decimal(rates.leadTimePerformanceRate || 0).times(SCORECARD_WEIGHTS.LEAD_TIME);

  const total = onTime.plus(quality).plus(fulfillment).plus(pricing).plus(leadTime);
  return total.toDecimalPlaces(2).toNumber();
}

/**
 * Maps a numeric evaluation score (0-100) to an enterprise letter grade
 */
export function mapScoreToGrade(score: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

