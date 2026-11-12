/**
 * Centralized Pricing Resolution Engine Contract
 * Feature: 012-price-list-engine
 * @module specs/012-price-list-engine/contracts/pricing-engine.contract
 */

import { z } from 'zod';

export const PricingResolutionContextSchema = z.object({
  companyId: z.string(),
  productId: z.string(),
  variantId: z.string().optional().nullable(),
  unitOfMeasureId: z.string(),
  quantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid positive decimal quantity'),
  customerId: z.string().optional().nullable(),
  customerGroupIds: z.array(z.string()).optional().default([]),
  salesChannelId: z.string().optional().nullable(),
  branchId: z.string().optional().nullable(),
  storeId: z.string().optional().nullable(),
  posTerminalId: z.string().optional().nullable(),
  transactionTimestamp: z.string().datetime().optional(),
  currencyId: z.string().optional().nullable(),
  allowManualOverride: z.boolean().optional().default(false),
  manualPrice: z.string().optional().nullable(),
  manualPriceReason: z.string().optional().nullable(),
});

export type PricingResolutionContext = z.infer<typeof PricingResolutionContextSchema>;

export const PriceSourceEnum = z.enum([
  'VARIANT',
  'PRODUCT_FALLBACK',
  'DEFAULT_FALLBACK',
  'MANUAL',
]);
export type PriceSource = z.infer<typeof PriceSourceEnum>;

export const ResolutionStatusEnum = z.enum([
  'RESOLVED',
  'MISSING_PRICE',
  'INVALID_CONTEXT',
  'CONFLICT',
  'MANUAL_OVERRIDE_REQUIRED',
]);
export type ResolutionStatus = z.infer<typeof ResolutionStatusEnum>;

export const PricingResolutionResultSchema = z.object({
  status: ResolutionStatusEnum,
  priceListId: z.string().optional().nullable(),
  priceListCode: z.string().optional().nullable(),
  priceListName: z.string().optional().nullable(),
  versionId: z.string().optional().nullable(),
  versionNumber: z.number().int().optional().nullable(),
  priceListItemId: z.string().optional().nullable(),
  productId: z.string(),
  variantId: z.string().optional().nullable(),
  unitOfMeasureId: z.string(),
  requestedQuantity: z.string(),
  normalizedQuantity: z.string(),
  baseUnitPrice: z.string(),
  quantityTierId: z.string().optional().nullable(),
  quantityTierUnitPrice: z.string().optional().nullable(),
  finalUnitPrice: z.string(),
  currencyId: z.string(),
  currencyCode: z.string(),
  taxInclusive: z.boolean(),
  priceSource: PriceSourceEnum,
  specificityRank: z.number().int().optional().nullable(),
  appliedScope: z.string().optional().nullable(),
  appliedPriority: z.number().int().optional().nullable(),
  pricingTimestamp: z.string().datetime(),
  warnings: z.array(z.string()).default([]),
  errorCode: z.string().optional().nullable(),
  explanation: z.string(),
});

export type PricingResolutionResult = z.infer<typeof PricingResolutionResultSchema>;

export const BulkPricingResolutionRequestSchema = z.object({
  companyId: z.string(),
  customerId: z.string().optional().nullable(),
  customerGroupIds: z.array(z.string()).optional().default([]),
  salesChannelId: z.string().optional().nullable(),
  branchId: z.string().optional().nullable(),
  storeId: z.string().optional().nullable(),
  posTerminalId: z.string().optional().nullable(),
  transactionTimestamp: z.string().datetime().optional(),
  currencyId: z.string().optional().nullable(),
  lines: z.array(
    z.object({
      lineId: z.string(),
      productId: z.string(),
      variantId: z.string().optional().nullable(),
      unitOfMeasureId: z.string(),
      quantity: z.string(),
      manualPrice: z.string().optional().nullable(),
      manualPriceReason: z.string().optional().nullable(),
    })
  ).min(1),
});

export type BulkPricingResolutionRequest = z.infer<typeof BulkPricingResolutionRequestSchema>;

export const BulkPricingResolutionResultSchema = z.object({
  overallStatus: z.enum(['SUCCESS', 'PARTIAL_FAILURE', 'CONFLICT']),
  resolvedCount: z.number().int(),
  failedCount: z.number().int(),
  results: z.array(
    z.object({
      lineId: z.string(),
      result: PricingResolutionResultSchema,
    })
  ),
});

export type BulkPricingResolutionResult = z.infer<typeof BulkPricingResolutionResultSchema>;

