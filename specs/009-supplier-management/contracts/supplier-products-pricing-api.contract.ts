/**
 * Supplier Products & Tiered Pricing API Interface & DTO Contracts
 * Product-supplier mapping, purchasing units (UOM), and effective-dated volume price schedules.
 * 
 * Branch: 009-supplier-management
 */

import { z } from 'zod';

export const PriceScheduleStatusSchema = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'EXPIRED',
]);
export type PriceScheduleStatus = z.infer<typeof PriceScheduleStatusSchema>;

// --- SUPPLIER PRODUCTS ---

export const CreateSupplierProductRequestSchema = z.object({
  supplierId: z.string(),
  productId: z.string(),
  variantId: z.string().nullable().optional(),
  supplierSku: z.string().max(100).nullable().optional(),
  supplierBarcode: z.string().max(100).nullable().optional(),
  purchaseUomId: z.string(),
  minOrderQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('1.0000'),
  leadTimeDays: z.number().int().min(0).default(7),
  isPreferred: z.boolean().default(false),
  notes: z.string().max(1000).nullable().optional(),
});
export type CreateSupplierProductRequest = z.input<typeof CreateSupplierProductRequestSchema>;

export const UpdateSupplierProductRequestSchema = CreateSupplierProductRequestSchema.partial().extend({
  id: z.string(),
});
export type UpdateSupplierProductRequest = z.infer<typeof UpdateSupplierProductRequestSchema>;

export interface SupplierProductDTO {
  id: string;
  supplierId: string;
  productId: string;
  productName: string;
  productSku: string;
  variantId: string | null;
  variantName: string | null;
  supplierSku: string | null;
  supplierBarcode: string | null;
  purchaseUomId: string;
  purchaseUomName: string;
  baseUomName: string;
  uomConversionFactor: string;
  minOrderQuantity: string;
  leadTimeDays: number;
  isPreferred: boolean;
  isActive: boolean;
  currentContractPrice: string | null;
  notes: string | null;
  createdAt: string;
}

// --- TIERED PRICING ---

export const PriceBreakInputSchema = z.object({
  id: z.string().optional(),
  minQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be positive numeric string'),
  maxQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).nullable().optional(),
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be positive unit price'),
});
export type PriceBreakInput = z.input<typeof PriceBreakInputSchema>;

export const CreatePriceScheduleRequestSchema = z.object({
  supplierProductId: z.string(),
  currencyId: z.string(),
  effectiveFrom: z.string(), // ISO datetime or YYYY-MM-DD
  effectiveTo: z.string().nullable().optional(),
  priceBreaks: z.array(PriceBreakInputSchema).min(1, 'At least one volume price tier is required'),
});
export type CreatePriceScheduleRequest = z.input<typeof CreatePriceScheduleRequestSchema>;

export const ApprovePriceScheduleRequestSchema = z.object({
  priceScheduleId: z.string(),
  decision: z.enum(['APPROVED', 'REJECTED']),
  comments: z.string().max(1000).optional(),
});
export type ApprovePriceScheduleRequest = z.infer<typeof ApprovePriceScheduleRequestSchema>;

export interface PriceBreakDTO {
  id: string;
  minQuantity: string;
  maxQuantity: string | null;
  unitPrice: string;
}

export interface SupplierProductPriceDTO {
  id: string;
  supplierProductId: string;
  currencyId: string;
  currencyCode: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: PriceScheduleStatus;
  approvedByEmployeeName: string | null;
  approvedAt: string | null;
  isActive: boolean;
  priceBreaks: PriceBreakDTO[];
  createdAt: string;
}

