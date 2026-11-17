/**
 * Purchase Receiving API Interface & DTO Contracts
 * Goods receiving, UOM conversion snapshots, and atomic posting engine integration.
 * 
 * Branch: 008-purchase-order-receiving
 */

import { z } from 'zod';

export const PurchaseReceiptStatusSchema = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'POSTED',
  'REJECTED',
  'CANCELLED',
  'REVERSED',
]);
export type PurchaseReceiptStatus = z.infer<typeof PurchaseReceiptStatusSchema>;

export const TrackingItemInputSchema = z.object({
  inventoryItemId: z.string(),
  trackingType: z.enum(['BATCH', 'SERIAL']),
  serialNumber: z.string().max(100).optional(),
  batchNumber: z.string().max(100).optional(),
  manufactureDate: z.string().optional(),
  expiryDate: z.string().optional(),
  quantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('1.0000'),
  locationId: z.string().nullable().optional(),
});
export type TrackingItemInput = z.infer<typeof TrackingItemInputSchema>;

export const PurchaseReceiptLineInputSchema = z.object({
  id: z.string().optional(),
  purchaseOrderLineId: z.string(),
  lineNumber: z.number().int().min(1),
  productId: z.string(),
  variantId: z.string().nullable().optional(),
  inventoryItemId: z.string().nullable().optional(),
  receivingUomId: z.string(),
  conversionFactorSnapshot: z.string().regex(/^\d+(\.\d{1,6})?$/).default('1.000000'),
  receivedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/),
  acceptedBaseQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  damagedStockBaseQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  damagedRejectedBaseQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  rejectedBaseQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  quarantineBaseQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/).default('0.0000'),
  actualSupplierPriceBase: z.string().regex(/^\d+(\.\d{1,4})?$/),
  destinationLocationId: z.string().nullable().optional(),
  damagedLocationId: z.string().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
  trackingItems: z.array(TrackingItemInputSchema).optional(),
});
export type PurchaseReceiptLineInput = z.input<typeof PurchaseReceiptLineInputSchema>;

export const CreatePurchaseReceiptRequestSchema = z.object({
  companyId: z.string(),
  purchaseOrderId: z.string(),
  branchId: z.string(),
  warehouseId: z.string(),
  supplierId: z.string(),
  deliveryNoteNumber: z.string().max(100).nullable().optional(),
  receivedDate: z.string(), // YYYY-MM-DD
  notes: z.string().max(2000).nullable().optional(),
  lines: z.array(PurchaseReceiptLineInputSchema).min(1, 'At least one receipt line is required'),
});
export type CreatePurchaseReceiptRequest = z.input<typeof CreatePurchaseReceiptRequestSchema>;

export const PostPurchaseReceiptRequestSchema = z.object({
  purchaseReceiptId: z.string(),
  idempotencyKey: z.string().min(10, 'Unique idempotency key required'),
  notes: z.string().max(1000).optional(),
});
export type PostPurchaseReceiptRequest = z.infer<typeof PostPurchaseReceiptRequestSchema>;

export interface PostPurchaseReceiptResultDTO {
  success: boolean;
  purchaseReceiptId: string;
  receiptNumber: string;
  inventoryTransactionId: string;
  inventoryTransactionNumber: string;
  status: PurchaseReceiptStatus;
  postedAt: string;
  parentPurchaseOrderStatus: string;
  affectedBalancesCount: number;
  ledgerEntriesCount: number;
  ledgerEntryIds: string[];
}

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
  sortBy: z.enum(['receiptNumber', 'receivedDate', 'status', 'createdAt']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});
export type PurchaseReceiptFilter = z.input<typeof PurchaseReceiptFilterSchema>;

export interface PurchaseReceiptLineDTO {
  id: string;
  purchaseReceiptId: string;
  purchaseOrderLineId: string;
  lineNumber: number;
  productId: string;
  productName: string;
  sku: string;
  variantId?: string | null;
  variantName?: string | null;
  inventoryItemId?: string | null;
  inventoryCode?: string | null;
  baseUomId?: string | null;
  baseUomCode?: string | null;
  baseUomName?: string | null;
  trackBatchLot?: boolean;
  trackSerialNumber?: boolean;
  trackExpiration?: boolean;
  receivingUomId: string;
  receivingUomName: string;
  conversionFactorSnapshot: string;
  receivedQuantity: string;
  receivedBaseQuantity: string;
  acceptedBaseQuantity: string;
  damagedStockBaseQuantity: string;
  damagedRejectedBaseQuantity: string;
  rejectedBaseQuantity: string;
  quarantineBaseQuantity: string;
  reversedBaseQuantity: string;
  poUnitPriceBase: string;
  actualSupplierPriceBase: string;
  priceVarianceAmount: string;
  priceVariancePercent: string;
  destinationLocationId?: string | null;
  destinationLocationName?: string | null;
  damagedLocationId?: string | null;
  damagedLocationName?: string | null;
  inspectionStatus: string;
  notes?: string | null;
  trackingItems?: any[];
}

export interface PurchaseReceiptDTO {
  id: string;
  companyId: string;
  purchaseOrderId: string;
  poNumber: string;
  branchId: string;
  branchName: string;
  warehouseId: string;
  warehouseName: string;
  warehouseCode?: string;
  isVirtualTransitWarehouse?: boolean;
  supplierId: string;
  supplierName: string;
  supplierCode?: string;
  inspectionStatus?: string;
  receiptNumber: string;
  status: PurchaseReceiptStatus;
  deliveryNoteNumber?: string | null;
  receivedDate: string;
  idempotencyKey: string;
  inventoryTransactionId?: string | null;
  receivedByEmployeeId?: string | null;
  receivedByName?: string | null;
  postedByEmployeeId?: string | null;
  postedByName?: string | null;
  postedAt?: string | null;
  notes?: string | null;
  lines: PurchaseReceiptLineDTO[];
  createdAt: string;
  updatedAt: string;
}

