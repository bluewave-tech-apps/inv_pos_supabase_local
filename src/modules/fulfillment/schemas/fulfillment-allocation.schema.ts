/**
 * Fulfillment Creation & Multi-Warehouse Allocation Zod Schemas
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/schemas/fulfillment-allocation.schema
 */

import { z } from 'zod';

export const FulfillmentPriorityEnum = z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']);

export const FulfillmentStatusEnum = z.enum([
  'DRAFT',
  'PENDING_ALLOCATION',
  'ALLOCATED',
  'WAITING_STOCK',
  'RESERVED',
  'PICKING',
  'PICKED',
  'QUALITY_CHECK',
  'QUALITY_FAILED',
  'QUALITY_PASSED',
  'PACKING',
  'PACKED',
  'READY_FOR_DISPATCH',
  'READY_FOR_PICKUP',
  'DISPATCHED',
  'PARTIALLY_FULFILLED',
  'COMPLETED',
  'CANCELLED',
]);

export const CreateFulfillmentLineSchema = z.object({
  salesOrderLineId: z.string().min(1, 'Sales order line ID is required'),
  inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
  requestedQuantity: z.number().positive('Requested quantity must be positive'),
  unitOfMeasureId: z.string().min(1, 'Unit of measure ID is required'),
  notes: z.string().optional(),
});

export const CreateFulfillmentRequestSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  salesOrderId: z.string().min(1, 'Sales order ID is required'),
  warehouseId: z.string().optional(), // If omitted, engine evaluates allocation precedence
  priority: FulfillmentPriorityEnum.default('NORMAL'),
  shippingAddressId: z.string().optional(),
  allowPartial: z.boolean().default(true),
  lines: z.array(CreateFulfillmentLineSchema).min(1, 'At least one line is required'),
  notes: z.string().optional(),
});

export const AllocateFulfillmentRequestSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  targetWarehouseId: z.string().optional(),
  forceCrossBranchApproval: z.boolean().default(false),
  idempotencyKey: z.string().min(1, 'Idempotency key is required'),
});

export const CrossBranchApprovalRequestSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  reason: z.string().min(5, 'Approval reason must be at least 5 characters'),
});

export const CancelFulfillmentRequestSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  fulfillmentId: z.string().min(1, 'Fulfillment ID is required'),
  reason: z.string().min(5, 'Cancellation reason must be at least 5 characters'),
});

export type CreateFulfillmentRequest = z.infer<typeof CreateFulfillmentRequestSchema>;
export type AllocateFulfillmentRequest = z.infer<typeof AllocateFulfillmentRequestSchema>;
export type CrossBranchApprovalRequest = z.infer<typeof CrossBranchApprovalRequestSchema>;
export type CancelFulfillmentRequest = z.infer<typeof CancelFulfillmentRequestSchema>;
export type CreateFulfillmentLineInput = z.infer<typeof CreateFulfillmentLineSchema>;
