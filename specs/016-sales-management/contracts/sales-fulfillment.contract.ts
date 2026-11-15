/**
 * Sales Fulfillment & Goods Issue Integration Contracts
 * Feature: 016-sales-management
 */

import { z } from 'zod';

export const FulfillmentLineAllocationSchema = z.object({
  salesOrderLineId: z.string().min(1, 'Sales Order Line ID is required'),
  requestedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be valid decimal with up to 4 decimal places'),
});

export const CreateFulfillmentRequestSchema = z.object({
  salesOrderId: z.string().min(1, 'Sales Order ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  carrierCode: z.string().max(50).optional(),
  trackingNumber: z.string().max(100).optional(),
  deliveryContactName: z.string().max(100).optional(),
  deliveryPhone: z.string().max(50).optional(),
  shippingAddressId: z.string().optional(),
  notes: z.string().max(1000).optional(),
  lines: z.array(FulfillmentLineAllocationSchema).min(1, 'At least one line item is required'),
});

export type CreateFulfillmentRequest = z.infer<typeof CreateFulfillmentRequestSchema>;

export const UpdatePickingProgressSchema = z.object({
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  lines: z.array(
    z.object({
      fulfillmentLineId: z.string().min(1),
      pickedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/),
      batchId: z.string().optional(),
      serialNumbers: z.array(z.string()).optional(),
    })
  ).min(1),
});

export type UpdatePickingProgressRequest = z.infer<typeof UpdatePickingProgressSchema>;

export const VerifyPackingRequestSchema = z.object({
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  lines: z.array(
    z.object({
      fulfillmentLineId: z.string().min(1),
      packedQuantity: z.string().regex(/^\d+(\.\d{1,4})?$/),
    })
  ).min(1),
});

export type VerifyPackingRequest = z.infer<typeof VerifyPackingRequestSchema>;

export const DispatchFulfillmentRequestSchema = z.object({
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  idempotencyKey: z.string().min(10, 'Idempotency key is required to guarantee atomic Goods Issue'),
  notes: z.string().max(500).optional(),
});

export type DispatchFulfillmentRequest = z.infer<typeof DispatchFulfillmentRequestSchema>;

export interface FulfillmentSummaryDto {
  id: string;
  fulfillmentNumber: string;
  salesOrderId: string;
  salesOrderNumber: string;
  warehouse: {
    id: string;
    code: string;
    name: string;
  };
  status: 'PENDING' | 'PICKING' | 'PACKED' | 'DISPATCHED' | 'DELIVERED' | 'CANCELLED';
  inventoryTransactionId?: string | null;
  carrierCode?: string | null;
  trackingNumber?: string | null;
  linesCount: number;
  dispatchedAt?: string | null;
  createdAt: string;
}
