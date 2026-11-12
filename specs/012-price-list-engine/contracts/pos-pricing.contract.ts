/**
 * POS Cart Pricing & Customer Change Protocol Contract
 * Feature: 012-price-list-engine
 * @module specs/012-price-list-engine/contracts/pos-pricing.contract
 */

import { z } from 'zod';
import { PricingResolutionResultSchema } from './pricing-engine.contract';

export const PosCartItemPricingRequestSchema = z.object({
  posTerminalId: z.string(),
  storeId: z.string(),
  branchId: z.string(),
  productId: z.string(),
  variantId: z.string().optional().nullable(),
  unitOfMeasureId: z.string(),
  quantity: z.string(),
  customerId: z.string().optional().nullable(),
});

export const PosCustomerChangeRecalculateRequestSchema = z.object({
  posTerminalId: z.string(),
  storeId: z.string(),
  branchId: z.string(),
  newCustomerId: z.string().optional().nullable(),
  cartLines: z.array(
    z.object({
      lineId: z.string(),
      productId: z.string(),
      variantId: z.string().optional().nullable(),
      productName: z.string(),
      unitOfMeasureId: z.string(),
      quantity: z.string(),
      currentUnitPrice: z.string(),
      currentLineTotal: z.string(),
      currentPriceListId: z.string().optional().nullable(),
    })
  ).min(1),
});

export const PosCustomerChangeDiffLineSchema = z.object({
  lineId: z.string(),
  productName: z.string(),
  quantity: z.string(),
  oldUnitPrice: z.string(),
  newUnitPrice: z.string(),
  oldLineTotal: z.string(),
  newLineTotal: z.string(),
  unitPriceVariance: z.string(),
  totalVariance: z.string(),
  appliedTierName: z.string().optional().nullable(),
  priceSource: z.string(),
  resolutionResult: PricingResolutionResultSchema,
});

export const PosCustomerChangeRecalculateResponseSchema = z.object({
  requiresConfirmation: z.boolean(),
  oldGrandTotal: z.string(),
  newGrandTotal: z.string(),
  netVariance: z.string(),
  hasPriceIncreases: z.boolean(),
  hasPriceDecreases: z.boolean(),
  lines: z.array(PosCustomerChangeDiffLineSchema),
});

export const PosManualPriceOverrideRequestSchema = z.object({
  posTerminalId: z.string(),
  lineId: z.string(),
  productId: z.string(),
  variantId: z.string().optional().nullable(),
  originalPrice: z.string(),
  overridePrice: z.string(),
  reason: z.string().min(3, 'Override reason is required'),
  supervisorPin: z.string().optional().nullable(),
});

