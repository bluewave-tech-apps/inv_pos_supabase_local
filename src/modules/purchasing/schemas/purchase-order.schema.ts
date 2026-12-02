/**
 * Purchase Order Zod Validation Schemas
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/schemas/purchase-order.schema
 */

import { z } from 'zod';

export const PurchaseOrderStatusSchema = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'PARTIALLY_RECEIVED',
  'FULLY_RECEIVED',
  'CLOSED',
  'CANCELLED',
]);

export const DiscountTypeSchema = z.enum(['PERCENTAGE', 'FIXED_AMOUNT']);

export const PurchaseOrderLineInputSchema = z.object({
  id: z.string().optional(),
  lineNumber: z.number().int().min(1),
  productId: z.string().min(1, 'Product is required'),
  variantId: z.string().nullable().optional(),
  inventoryItemId: z.string().nullable().optional(),
  purchaseUomId: z.string().min(1, 'Purchase UOM is required'),
  conversionFactor: z
    .string()
    .regex(/^\d+(\.\d{1,6})?$/, 'Must be a positive decimal string')
    .default('1.000000')
    .refine((val) => Number(val) > 0, 'Conversion factor must be greater than zero'),
  orderedQuantity: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Must be a positive decimal string')
    .refine((val) => Number(val) > 0, 'Ordered quantity must be greater than zero'),
  unitPrice: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid decimal string')
    .refine((val) => Number(val) >= 0, 'Unit price must be non-negative'),
  discountType: DiscountTypeSchema.nullable().optional(),
  discountValue: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Discount value must be a valid decimal')
    .default('0.0000'),
  taxRatePercent: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Tax rate percent must be a valid decimal')
    .default('0.0000'),
  isInspectionRequired: z.boolean().default(false),
  notes: z.string().max(1000).nullable().optional(),
});

export const CreatePurchaseOrderRequestSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  branchId: z.string().min(1, 'Branch ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  supplierId: z.string().min(1, 'Supplier ID is required'),
  orderDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Order date must be YYYY-MM-DD'),
  expectedDeliveryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected delivery date must be YYYY-MM-DD')
    .nullable()
    .optional(),
  currencyId: z.string().nullable().optional(),
  exchangeRate: z.string().regex(/^\d+(\.\d{1,6})?$/).default('1.000000'),
  paymentTerms: z.string().max(100).nullable().optional(),
  referenceNumber: z.string().max(100).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  lines: z.array(PurchaseOrderLineInputSchema).min(1, 'At least one line item is required'),
});

export const CreatePurchaseOrderServerInputSchema = CreatePurchaseOrderRequestSchema.omit({
  companyId: true,
});

export const UpdatePurchaseOrderRequestSchema = CreatePurchaseOrderRequestSchema.partial().extend({
  id: z.string().min(1, 'Purchase Order ID is required'),
});

export const UpdateDraftPurchaseOrderServerInputSchema = CreatePurchaseOrderServerInputSchema.extend({
  purchaseOrderId: z.string().min(1, 'Purchase Order ID is required'),
});

export const UpdateDraftPurchaseOrderRequestSchema = CreatePurchaseOrderRequestSchema.extend({
  purchaseOrderId: z.string().min(1, 'Purchase Order ID is required'),
});

export const SubmitPurchaseOrderRequestSchema = z.object({
  purchaseOrderId: z.string().min(1, 'Purchase Order ID is required'),
  comments: z.string().max(1000).optional(),
});

export const ApprovePurchaseOrderRequestSchema = z.object({
  purchaseOrderId: z.string().min(1, 'Purchase Order ID is required'),
  comments: z.string().max(1000).optional(),
});

export const RejectPurchaseOrderRequestSchema = z.object({
  purchaseOrderId: z.string().min(1, 'Purchase Order ID is required'),
  rejectionReason: z.string().min(3, 'Rejection reason must be at least 3 characters').max(1000),
});

export const ReturnPurchaseOrderRequestSchema = z.object({
  purchaseOrderId: z.string().min(1, 'Purchase Order ID is required'),
  comments: z
    .string()
    .trim()
    .min(3, 'Correction instructions must be at least 3 characters')
    .max(1000),
});

export const RevisePurchaseOrderRequestSchema = z.object({
  purchaseOrderId: z.string().min(1, 'Purchase Order ID is required'),
  revisionReason: z.string().min(5, 'Formal revision reason is required (min 5 chars)').max(2000),
  lines: z.array(PurchaseOrderLineInputSchema).min(1, 'At least one line item is required'),
});

export const ClosePurchaseOrderRequestSchema = z.object({
  purchaseOrderId: z.string().min(1, 'Purchase Order ID is required'),
  closureReason: z.string().min(5, 'Mandatory closure reason (min 5 chars)').max(1000),
});

export const ReassignPurchaseOrderWarehouseSchema = z.object({
  purchaseOrderId: z.string().min(1, 'Purchase Order ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
});
export type ReassignPurchaseOrderWarehouseInput = z.infer<
  typeof ReassignPurchaseOrderWarehouseSchema
>;

export const PurchaseOrderFilterSchema = z.object({
  companyId: z.string().optional(),
  branchId: z.string().optional(),
  warehouseId: z.string().optional(),
  supplierId: z.string().optional(),
  status: PurchaseOrderStatusSchema.optional(),
  statuses: z.array(PurchaseOrderStatusSchema).optional(),
  search: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
  sortBy: z
    .enum(['poNumber', 'orderDate', 'expectedDeliveryDate', 'grandTotal', 'status', 'createdAt'])
    .default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type PurchaseOrderLineInput = z.input<typeof PurchaseOrderLineInputSchema>;
export type CreatePurchaseOrderRequest = z.input<typeof CreatePurchaseOrderRequestSchema>;
export type CreatePurchaseOrderServerInput = z.input<typeof CreatePurchaseOrderServerInputSchema>;
export type UpdatePurchaseOrderRequest = z.infer<typeof UpdatePurchaseOrderRequestSchema>;
export type UpdateDraftPurchaseOrderServerInput = z.input<typeof UpdateDraftPurchaseOrderServerInputSchema>;
export type UpdateDraftPurchaseOrderRequest = z.input<typeof UpdateDraftPurchaseOrderRequestSchema>;
export type SubmitPurchaseOrderRequest = z.infer<typeof SubmitPurchaseOrderRequestSchema>;
export type ApprovePurchaseOrderRequest = z.infer<typeof ApprovePurchaseOrderRequestSchema>;
export type RejectPurchaseOrderRequest = z.infer<typeof RejectPurchaseOrderRequestSchema>;
export type ReturnPurchaseOrderRequest = z.infer<typeof ReturnPurchaseOrderRequestSchema>;
export type RevisePurchaseOrderRequest = z.input<typeof RevisePurchaseOrderRequestSchema>;
export type ClosePurchaseOrderRequest = z.infer<typeof ClosePurchaseOrderRequestSchema>;
export type PurchaseOrderFilter = z.input<typeof PurchaseOrderFilterSchema>;
