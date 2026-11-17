/**
 * Purchase Receipt Zod Validation Schemas
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/schemas/purchase-receipt.schema
 */

import { z } from 'zod';
import { QuickOnboardInventoryItemSchema } from '@/modules/inventory/schemas/inventory-item.schema';

export const PurchaseReceiptStatusSchema = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'POSTED',
  'REJECTED',
  'CANCELLED',
  'REVERSED',
]);

export const TrackingItemInputSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory item is required'),
  trackingType: z.enum(['BATCH', 'SERIAL']),
  serialNumber: z.string().max(100).optional(),
  batchNumber: z.string().max(100).optional(),
  manufactureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD').optional(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD').optional(),
  quantity: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid positive decimal string')
    .default('1.0000'),
  locationId: z.string().nullable().optional(),
});

export const PurchaseReceiptLineInputSchema = z.object({
  id: z.string().optional(),
  purchaseOrderLineId: z.string().min(1, 'Purchase order line ID is required'),
  lineNumber: z.number().int().min(1),
  productId: z.string().min(1, 'Product is required'),
  variantId: z.string().nullable().optional(),
  inventoryItemId: z.string().nullable().optional(),
  receivingUomId: z.string().min(1, 'Receiving UOM is required'),
  conversionFactorSnapshot: z
    .string()
    .regex(/^\d+(\.\d{1,6})?$/, 'Must be a valid positive decimal string')
    .default('1.000000'),
  receivedQuantity: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid positive decimal string')
    .refine((val) => Number(val) > 0, 'Received quantity must be greater than zero'),
  acceptedBaseQuantity: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid decimal string')
    .default('0.0000'),
  damagedStockBaseQuantity: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid decimal string')
    .default('0.0000'),
  damagedRejectedBaseQuantity: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid decimal string')
    .default('0.0000'),
  rejectedBaseQuantity: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid decimal string')
    .default('0.0000'),
  quarantineBaseQuantity: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid decimal string')
    .default('0.0000'),
  actualSupplierPriceBase: z
    .string()
    .regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid non-negative decimal string'),
  destinationLocationId: z.string().nullable().optional(),
  damagedLocationId: z.string().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  trackingItems: z.array(TrackingItemInputSchema).optional(),
});

export const CreatePurchaseReceiptRequestSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  purchaseOrderId: z.string().min(1, 'Purchase Order ID is required'),
  branchId: z.string().min(1, 'Branch ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  supplierId: z.string().min(1, 'Supplier ID is required'),
  deliveryNoteNumber: z.string().max(100).nullable().optional(),
  receivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Received date must be YYYY-MM-DD'),
  notes: z.string().max(2000).nullable().optional(),
  lines: z.array(PurchaseReceiptLineInputSchema).min(1, 'At least one receipt line is required'),
});

export const CreatePurchaseReceiptServerInputSchema = CreatePurchaseReceiptRequestSchema.omit({
  companyId: true,
});

export const PostPurchaseReceiptRequestSchema = z.object({
  purchaseReceiptId: z.string().min(1, 'Purchase Receipt ID is required'),
  idempotencyKey: z.string().min(10, 'Unique idempotency key required (min 10 chars)'),
  notes: z.string().max(1000).optional(),
});

export const PurchaseReceiptFilterSchema = z.object({
  companyId: z.string().optional(),
  purchaseOrderId: z.string().optional(),
  branchId: z.string().optional(),
  warehouseId: z.string().optional(),
  supplierId: z.string().optional(),
  status: PurchaseReceiptStatusSchema.optional(),
  search: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
  sortBy: z
    .enum(['receiptNumber', 'receivedDate', 'status', 'createdAt'])
    .default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export type TrackingItemInput = z.infer<typeof TrackingItemInputSchema>;
export type PurchaseReceiptLineInput = z.input<typeof PurchaseReceiptLineInputSchema>;
export type CreatePurchaseReceiptRequest = z.input<typeof CreatePurchaseReceiptRequestSchema>;

export const AssociateReceiptLineInventoryItemSchema = z.object({
  purchaseReceiptLineId: z.string().min(1, 'Receipt line ID is required'),
  inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
  alsoUpdatePoLine: z.boolean().default(true),
});
export type AssociateReceiptLineInventoryItemInput = z.input<
  typeof AssociateReceiptLineInventoryItemSchema
>;

export const QuickOnboardAndAssociateLineSchema = QuickOnboardInventoryItemSchema.extend({
  purchaseOrderLineId: z.string().nullable().optional(),
  purchaseReceiptLineId: z.string().nullable().optional(),
});
export type QuickOnboardAndAssociateLineInput = z.input<typeof QuickOnboardAndAssociateLineSchema>;

export const ReassignReceiptWarehouseSchema = z.object({
  purchaseReceiptId: z.string().min(1, 'Purchase Receipt ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  alsoUpdatePoIfTransit: z.boolean().default(true),
});
export type ReassignReceiptWarehouseInput = z.input<typeof ReassignReceiptWarehouseSchema>;

export const CheckSerialConflictsInputSchema = z.object({
  serialNumbers: z.array(z.string().trim().min(1).max(100)).min(1).max(1000),
});
export type CheckSerialConflictsInput = z.infer<typeof CheckSerialConflictsInputSchema>;

export type CreatePurchaseReceiptServerInput = z.input<typeof CreatePurchaseReceiptServerInputSchema>;
export type PostPurchaseReceiptRequest = z.infer<typeof PostPurchaseReceiptRequestSchema>;
export type PurchaseReceiptFilter = z.input<typeof PurchaseReceiptFilterSchema>;
