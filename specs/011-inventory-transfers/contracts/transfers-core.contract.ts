/**
 * Transfers Core Contract & Schemas
 * Feature: 011-inventory-transfers
 */

import { z } from 'zod';

export const TransferPrioritySchema = z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']);
export type TransferPriority = z.infer<typeof TransferPrioritySchema>;

export const TransferStatusSchema = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'PARTIALLY_PICKED',
  'PICKED',
  'PARTIALLY_DISPATCHED',
  'IN_TRANSIT',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'UNDER_INVESTIGATION',
  'COMPLETED',
  'CANCELLED',
  'REJECTED',
]);
export type TransferStatus = z.infer<typeof TransferStatusSchema>;

export const CreateTransferItemInputSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory Item ID is required'),
  productVariantId: z.string().min(1, 'Product Variant ID is required'),
  uomId: z.number().int().positive('Valid UOM ID is required'),
  quantityRequested: z.string().refine((val) => Number(val) > 0, {
    message: 'Requested quantity must be greater than zero',
  }),
  notes: z.string().optional(),
});
export type CreateTransferItemInput = z.infer<typeof CreateTransferItemInputSchema>;

export const CreateTransferRequestSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  sourceWarehouseId: z.string().min(1, 'Source Warehouse ID is required'),
  destinationWarehouseId: z.string().min(1, 'Destination Warehouse ID is required'),
  priority: TransferPrioritySchema.default('NORMAL'),
  reason: z.string().optional(),
  notes: z.string().optional(),
  expectedDispatchDate: z.string().datetime().optional(),
  expectedReceiptDate: z.string().datetime().optional(),
  items: z.array(CreateTransferItemInputSchema).min(1, 'At least one item is required'),
  idempotencyKey: z.string().uuid('Valid UUID idempotency key required'),
}).refine((data) => data.sourceWarehouseId !== data.destinationWarehouseId, {
  message: 'Source and Destination warehouses must be different',
  path: ['destinationWarehouseId'],
});
export type CreateTransferRequest = z.infer<typeof CreateTransferRequestSchema>;

export const UpdateDraftTransferRequestSchema = z.object({
  transferId: z.string().min(1),
  sourceWarehouseId: z.string().optional(),
  destinationWarehouseId: z.string().optional(),
  priority: TransferPrioritySchema.optional(),
  reason: z.string().optional(),
  notes: z.string().optional(),
  expectedDispatchDate: z.string().datetime().optional(),
  expectedReceiptDate: z.string().datetime().optional(),
  items: z.array(CreateTransferItemInputSchema).optional(),
});
export type UpdateDraftTransferRequest = z.infer<typeof UpdateDraftTransferRequestSchema>;

export const SubmitTransferRequestSchema = z.object({
  transferId: z.string().min(1),
  idempotencyKey: z.string().uuid(),
  notes: z.string().optional(),
});
export type SubmitTransferRequest = z.infer<typeof SubmitTransferRequestSchema>;

export const ApproveTransferRequestSchema = z.object({
  transferId: z.string().min(1),
  comments: z.string().optional(),
  idempotencyKey: z.string().uuid(),
  lineApprovals: z.array(
    z.object({
      transferItemId: z.string().min(1),
      quantityApproved: z.string().refine((val) => Number(val) > 0),
    })
  ).optional(),
});
export type ApproveTransferRequest = z.infer<typeof ApproveTransferRequestSchema>;

export const RejectTransferRequestSchema = z.object({
  transferId: z.string().min(1),
  reason: z.string().min(5, 'Rejection reason must be at least 5 characters'),
  idempotencyKey: z.string().uuid(),
});
export type RejectTransferRequest = z.infer<typeof RejectTransferRequestSchema>;

export const ReturnTransferForCorrectionSchema = z.object({
  transferId: z.string().min(1),
  feedback: z.string().min(5, 'Correction feedback is required'),
  idempotencyKey: z.string().uuid(),
});
export type ReturnTransferForCorrection = z.infer<typeof ReturnTransferForCorrectionSchema>;

export const CancelTransferRequestSchema = z.object({
  transferId: z.string().min(1),
  cancellationReason: z.string().min(5, 'Cancellation reason is required'),
  idempotencyKey: z.string().uuid(),
});
export type CancelTransferRequest = z.infer<typeof CancelTransferRequestSchema>;

export const QueryTransfersFilterSchema = z.object({
  companyId: z.string().optional(),
  sourceWarehouseId: z.string().optional(),
  destinationWarehouseId: z.string().optional(),
  status: z.array(TransferStatusSchema).optional(),
  priority: z.array(TransferPrioritySchema).optional(),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  searchTerm: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
});
export type QueryTransfersFilter = z.infer<typeof QueryTransfersFilterSchema>;

