/**
 * Commercial Sales & Return Pricing Snapshot Contract
 * Feature: 012-price-list-engine
 * @module specs/012-price-list-engine/contracts/sales-pricing.contract
 */

import { z } from 'zod';

export const PricingSnapshotSchema = z.object({
  priceListId: z.string(),
  priceListCode: z.string(),
  priceListName: z.string(),
  versionId: z.string(),
  versionNumber: z.number().int(),
  priceListItemId: z.string(),
  quantityTierId: z.string().optional().nullable(),
  baseUnitPrice: z.string(),
  tierUnitPrice: z.string().optional().nullable(),
  finalUnitPrice: z.string(),
  currencyId: z.string(),
  currencyCode: z.string(),
  taxInclusive: z.boolean(),
  priceSource: z.enum(['VARIANT', 'PRODUCT_FALLBACK', 'DEFAULT_FALLBACK', 'MANUAL']),
  specificityRank: z.number().int(),
  assignmentScope: z.string(),
  targetEntityId: z.string().optional().nullable(),
  resolvedAt: z.string().datetime(),
});

export type PricingSnapshot = z.infer<typeof PricingSnapshotSchema>;

export const SalesReturnLinePricingValidationRequestSchema = z.object({
  originalSalesInvoiceLineId: z.string(),
  returnQuantity: z.string(),
});

export const SalesReturnLinePricingValidationResultSchema = z.object({
  isValid: z.boolean(),
  originalUnitPrice: z.string(),
  originalPriceListVersionId: z.string(),
  originalTaxRate: z.string(),
  maxReturnableQuantity: z.string(),
  requestedReturnQuantity: z.string(),
  refundUnitPrice: z.string(),
  refundLineTotal: z.string(),
  discrepancyWarning: z.string().optional().nullable(),
});

