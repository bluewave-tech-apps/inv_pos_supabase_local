/**
 * Purchase Orders API Interface & DTO Contracts
 * Commercial purchase order lifecycle, approvals, and line-item management.
 * 
 * Branch: 008-purchase-order-receiving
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
export type PurchaseOrderStatus = z.infer<typeof PurchaseOrderStatusSchema>;

export const DiscountTypeSchema = z.enum(['PERCENTAGE', 'FIXED_AMOUNT']);
export type DiscountType = z.infer<typeof DiscountTypeSchema>;

export const PurchaseOrderLineInputSchema = z.object({
  id: z.string().optional(),
  lineNumber: z.number().int().min(1),
  productId: z.string(),
  variantId: z.string().nullable().optional(),
  inventoryItemId: z.string().nullable().optional(),
  purchaseUomId: z.string(),
  conversionFactor: z.string().regex(/^\d+(\.\d{1,6})?$/, 'Must be positive numeric string').default('1.000000'),
  orderedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be positive numeric string'),
  unitPrice: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be non-negative numeric string'),
  discountType: DiscountTypeSchema.nullable().optional(),
  discountValue: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  taxRatePercent: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  isInspectionRequired: z.boolean().default(false),
  notes: z.string().max(1000).nullable().optional(),
});
export type PurchaseOrderLineInput = z.input<typeof PurchaseOrderLineInputSchema>;

export const CreatePurchaseOrderRequestSchema = z.object({
  companyId: z.string(),
  branchId: z.string(),
  warehouseId: z.string(),
  supplierId: z.string(),
  orderDate: z.string(), // ISO date YYYY-MM-DD
  expectedDeliveryDate: z.string().nullable().optional(),
  currencyId: z.string().nullable().optional(),
  exchangeRate: z.string().default('1.000000'),
  paymentTerms: z.string().max(100).nullable().optional(),
  referenceNumber: z.string().max(100).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  lines: z.array(PurchaseOrderLineInputSchema).min(1, 'At least one line item is required'),
});
export type CreatePurchaseOrderRequest = z.input<typeof CreatePurchaseOrderRequestSchema>;

export const UpdatePurchaseOrderRequestSchema = CreatePurchaseOrderRequestSchema.partial().extend({
  id: z.string(),
});
export type UpdatePurchaseOrderRequest = z.infer<typeof UpdatePurchaseOrderRequestSchema>;

export const SubmitPurchaseOrderRequestSchema = z.object({
  purchaseOrderId: z.string(),
  comments: z.string().max(1000).optional(),
});
export type SubmitPurchaseOrderRequest = z.infer<typeof SubmitPurchaseOrderRequestSchema>;

export const ApprovePurchaseOrderRequestSchema = z.object({
  purchaseOrderId: z.string(),
  comments: z.string().max(1000).optional(),
});
export type ApprovePurchaseOrderRequest = z.infer<typeof ApprovePurchaseOrderRequestSchema>;

export const RejectPurchaseOrderRequestSchema = z.object({
  purchaseOrderId: z.string(),
  rejectionReason: z.string().min(3, 'Rejection reason is required').max(1000),
});
export type RejectPurchaseOrderRequest = z.infer<typeof RejectPurchaseOrderRequestSchema>;

export const ReturnPurchaseOrderRequestSchema = z.object({
  purchaseOrderId: z.string().min(1, 'Purchase Order ID is required'),
  comments: z
    .string()
    .trim()
    .min(3, 'Correction instructions must be at least 3 characters')
    .max(1000),
});
export type ReturnPurchaseOrderRequest = z.infer<typeof ReturnPurchaseOrderRequestSchema>;

export const UpdateDraftPurchaseOrderRequestSchema = CreatePurchaseOrderRequestSchema.extend({
  purchaseOrderId: z.string().min(1, 'Purchase Order ID is required'),
});
export type UpdateDraftPurchaseOrderRequest = z.input<typeof UpdateDraftPurchaseOrderRequestSchema>;

export const RevisePurchaseOrderRequestSchema = z.object({
  purchaseOrderId: z.string(),
  revisionReason: z.string().min(5, 'Formal revision reason is required').max(2000),
  lines: z.array(PurchaseOrderLineInputSchema).min(1),
});
export type RevisePurchaseOrderRequest = z.input<typeof RevisePurchaseOrderRequestSchema>;

export const ClosePurchaseOrderRequestSchema = z.object({
  purchaseOrderId: z.string(),
  closureReason: z.string().min(5, 'Mandatory closure reason').max(1000),
});
export type ClosePurchaseOrderRequest = z.infer<typeof ClosePurchaseOrderRequestSchema>;

export const ReassignPurchaseOrderWarehouseSchema = z.object({
  purchaseOrderId: z.string().min(1, 'Purchase Order ID is required'),
  warehouseId: z.string().min(1, 'Destination Warehouse ID is required'),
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
  sortBy: z.enum(['poNumber', 'orderDate', 'expectedDeliveryDate', 'grandTotal', 'status', 'createdAt']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});
export type PurchaseOrderFilter = z.input<typeof PurchaseOrderFilterSchema>;

export interface PurchaseOrderLineDTO {
  id: string;
  purchaseOrderId: string;
  lineNumber: number;
  productId: string;
  productName: string;
  sku: string;
  variantId?: string | null;
  variantName?: string | null;
  inventoryItemId?: string | null;
  inventoryCode?: string | null;
  purchaseUomId: string;
  purchaseUomName: string;
  conversionFactor: string;
  orderedQuantity: string;
  orderedBaseQuantity: string;
  receivedBaseQuantity: string;
  remainingBaseQuantity: string;
  unitPrice: string;
  discountType?: string | null;
  discountValue: string;
  discountAmount: string;
  taxRatePercent: string;
  taxAmount: string;
  lineTotal: string;
  isInspectionRequired: boolean;
  notes?: string | null;
}

export interface PurchaseOrderApprovalDTO {
  id: string;
  stepNumber: number;
  decision: string;
  approverEmployeeId: string;
  approverName?: string | null;
  comments?: string | null;
  decidedAt: string;
}

export interface PurchaseOrderDTO {
  id: string;
  companyId: string;
  branchId: string;
  branchName: string;
  warehouseId: string;
  warehouseName: string;
  warehouseCode?: string;
  isVirtualTransitWarehouse?: boolean;
  supplierId: string;
  supplierName: string;
  supplierCode: string;
  poNumber: string;
  status: PurchaseOrderStatus;
  orderDate: string;
  expectedDeliveryDate?: string | null;
  currencyId?: string | null;
  currencyCode?: string | null;
  exchangeRate: string;
  paymentTerms?: string | null;
  referenceNumber?: string | null;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  grandTotal: string;
  revisionNumber: number;
  notes?: string | null;
  closureReason?: string | null;
  createdByEmployeeId?: string | null;
  createdByName?: string | null;
  approvedByEmployeeId?: string | null;
  approvedByName?: string | null;
  approvedAt?: string | null;
  submittedAt?: string | null;
  closedAt?: string | null;
  lines: PurchaseOrderLineDTO[];
  approvals?: PurchaseOrderApprovalDTO[];
  createdAt: string;
  updatedAt: string;
}

