/**
 * Centralized Pricing Resolution Engine Zod Schemas
 * Feature: 012-price-list-engine
 * @module modules/pricing/schemas/pricing-engine.schema
 */

import { z } from 'zod'

export const PriceSourceEnum = z.enum([
  'VARIANT',
  'PRODUCT_FALLBACK',
  'DEFAULT_FALLBACK',
  'MANUAL',
])
export type PriceSource = z.infer<typeof PriceSourceEnum>

export const ResolutionStatusEnum = z.enum([
  'RESOLVED',
  'MISSING_PRICE',
  'INVALID_CONTEXT',
  'CONFLICT',
  'MANUAL_OVERRIDE_REQUIRED',
])
export type ResolutionStatus = z.infer<typeof ResolutionStatusEnum>

export const PricingResolutionContextSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  productId: z.string().min(1, 'Product ID is required'),
  variantId: z.string().optional().nullable(),
  unitOfMeasureId: z.string().min(1, 'Unit of Measure ID is required'),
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
})
export type PricingResolutionContextInput = z.infer<typeof PricingResolutionContextSchema>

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
  priceSource: PriceSourceEnum,
  specificityRank: z.number().int(),
  assignmentScope: z.string(),
  targetEntityId: z.string().optional().nullable(),
  resolvedAt: z.string().datetime(),
})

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
  snapshot: PricingSnapshotSchema.optional().nullable(),
})
export type PricingResolutionResultOutput = z.infer<typeof PricingResolutionResultSchema>

export const BulkPricingResolutionRequestSchema = z.object({
  companyId: z.string().min(1),
  customerId: z.string().optional().nullable(),
  customerGroupIds: z.array(z.string()).optional().default([]),
  salesChannelId: z.string().optional().nullable(),
  branchId: z.string().optional().nullable(),
  storeId: z.string().optional().nullable(),
  posTerminalId: z.string().optional().nullable(),
  transactionTimestamp: z.string().datetime().optional(),
  currencyId: z.string().optional().nullable(),
  lines: z
    .array(
      z.object({
        lineId: z.string().min(1),
        productId: z.string().min(1),
        variantId: z.string().optional().nullable(),
        unitOfMeasureId: z.string().min(1),
        quantity: z.string().regex(/^\d+(\.\d{1,4})?$/),
        manualPrice: z.string().optional().nullable(),
        manualPriceReason: z.string().optional().nullable(),
      })
    )
    .min(1, 'Cart must contain at least 1 line for resolution'),
})
export type BulkPricingResolutionRequestInput = z.infer<typeof BulkPricingResolutionRequestSchema>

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
})
export type BulkPricingResolutionResultOutput = z.infer<typeof BulkPricingResolutionResultSchema>
