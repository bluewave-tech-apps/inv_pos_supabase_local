/**
 * Price Items & Quantity Tiers Zod Validation Schemas
 * Feature: 012-price-list-engine
 * @module modules/pricing/schemas/price-item.schema
 */

import { z } from 'zod'

export const QuantityTierInputSchema = z.object({
  id: z.string().optional(),
  minQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be a positive decimal quantity'),
  maxQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be a positive decimal quantity').optional().nullable(),
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be a non-negative decimal price'),
  tierSequence: z.number().int().default(1),
})

export const CreatePriceItemRequestSchema = z.object({
  versionId: z.string().min(1, 'Version ID is required'),
  productId: z.string().min(1, 'Product ID is required'),
  productVariantId: z.string().optional().nullable(),
  unitOfMeasureId: z.string().min(1, 'Unit of Measure ID is required'),
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be a non-negative decimal price'),
  quantityTiers: z.array(QuantityTierInputSchema).optional().default([]),
})

export const UpdatePriceItemRequestSchema = z.object({
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  unitOfMeasureId: z.string().optional(),
  isActive: z.boolean().optional(),
  quantityTiers: z.array(QuantityTierInputSchema).optional(),
})

export const BulkImportRowSchema = z.object({
  productCode: z.string().min(1, 'Product code is required'),
  variantCode: z.string().optional().nullable(),
  sku: z.string().optional().nullable(),
  barcode: z.string().optional().nullable(),
  uomCode: z.string().min(1, 'UOM code is required'),
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Valid unit price is required'),
  tier1Min: z.string().optional().nullable(),
  tier1Max: z.string().optional().nullable(),
  tier1Price: z.string().optional().nullable(),
  tier2Min: z.string().optional().nullable(),
  tier2Max: z.string().optional().nullable(),
  tier2Price: z.string().optional().nullable(),
  tier3Min: z.string().optional().nullable(),
  tier3Max: z.string().optional().nullable(),
  tier3Price: z.string().optional().nullable(),
})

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
})

export type QuantityTierInput = z.infer<typeof QuantityTierInputSchema>
export type CreatePriceItemInput = z.infer<typeof CreatePriceItemRequestSchema>
export type UpdatePriceItemInput = z.infer<typeof UpdatePriceItemRequestSchema>
export type BulkImportRow = z.infer<typeof BulkImportRowSchema>
export type BulkImportDryRunResult = z.infer<typeof BulkImportDryRunResultSchema>
