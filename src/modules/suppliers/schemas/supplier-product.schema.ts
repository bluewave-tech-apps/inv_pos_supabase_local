/**
 * Supplier Product Catalog Zod Validation Schemas
 * Feature: 009-supplier-management (US4: T039)
 * @module modules/suppliers/schemas/supplier-product.schema
 */

import { z } from 'zod';

export const CreateSupplierProductSchema = z.object({
  supplierId: z.string().min(1, 'Supplier ID is required'),
  productId: z.string().min(1, 'Product ID is required'),
  variantId: z.string().nullish(),
  supplierSku: z.string().max(100).nullish(),
  supplierBarcode: z.string().max(100).nullish(),
  purchaseUomId: z.string().min(1, 'Purchase UOM is required'),
  minOrderQuantity: z
    .string()
    .default('1.0000')
    .refine((val) => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'Minimum order quantity must be greater than zero',
    }),
  leadTimeDays: z.number().int().min(0, 'Lead time days must be 0 or greater').default(7),
  isPreferred: z.boolean().default(false),
  notes: z.string().max(500).nullish(),
});

export const UpdateSupplierProductSchema = z.object({
  id: z.string().min(1, 'Mapping ID is required'),
  supplierId: z.string().min(1, 'Supplier ID is required'),
  supplierSku: z.string().max(100).nullish(),
  supplierBarcode: z.string().max(100).nullish(),
  purchaseUomId: z.string().min(1).optional(),
  minOrderQuantity: z
    .string()
    .refine((val) => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'Minimum order quantity must be greater than zero',
    })
    .optional(),
  leadTimeDays: z.number().int().min(0).optional(),
  isPreferred: z.boolean().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().max(500).nullish(),
});

export type CreateSupplierProductInput = z.input<typeof CreateSupplierProductSchema>;
export type UpdateSupplierProductInput = z.input<typeof UpdateSupplierProductSchema>;
