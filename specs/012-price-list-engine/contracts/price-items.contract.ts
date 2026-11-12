/**
 * Price Items & Quantity Tiers Contract
 * Feature: 012-price-list-engine
 * @module specs/012-price-list-engine/contracts/price-items.contract
 */

import { z } from 'zod';

export const QuantityTierInputSchema = z.object({
  id: z.string().optional(),
  minQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be a positive decimal quantity'),
  maxQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be a positive decimal quantity').optional().nullable(),
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be a non-negative decimal price'),
  tierSequence: z.number().int().default(1),
});

export const CreatePriceItemRequestSchema = z.object({
  versionId: z.string(),
  productId: z.string(),
  productVariantId: z.string().optional().nullable(),
  unitOfMeasureId: z.string(),
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be a non-negative decimal price'),
  quantityTiers: z.array(QuantityTierInputSchema).optional().default([]),
});

export const UpdatePriceItemRequestSchema = z.object({
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  unitOfMeasureId: z.string().optional(),
  isActive: z.boolean().optional(),
  quantityTiers: z.array(QuantityTierInputSchema).optional(),
});

export const BulkImportRowSchema = z.object({
  productCode: z.string().min(1),
  variantCode: z.string().optional().nullable(),
  sku: z.string().optional().nullable(),
  barcode: z.string().optional().nullable(),
  uomCode: z.string().min(1),
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/),
  tier1Min: z.string().optional().nullable(),
  tier1Max: z.string().optional().nullable(),
  tier1Price: z.string().optional().nullable(),
  tier2Min: z.string().optional().nullable(),
  tier2Max: z.string().optional().nullable(),
  tier2Price: z.string().optional().nullable(),
  tier3Min: z.string().optional().nullable(),
  tier3Max: z.string().optional().nullable(),
  tier3Price: z.string().optional().nullable(),
});

export const BulkImportDryRunResultSchema = z.object({
  totalRows: z.number().int(),
  validRows: z.number().int(),
  invalidRows: z.number().int(),
  errors: z.array(
    z.object({
      rowNumber: z.number().int(),
      productCode: z.string().optional(),
      field: z.string(),
      message: z.string(),
    })
  ),
  canCommit: z.boolean(),
});

