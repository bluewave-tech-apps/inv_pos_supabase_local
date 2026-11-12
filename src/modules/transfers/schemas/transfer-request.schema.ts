/**
 * Zod Validation Schemas for Transfer Requests, Multi-Tier Approvals & Cancellations
 * Feature: 011-inventory-transfers (T013)
 */

import { z } from 'zod';
import { toTransferDecimal } from '../utils/transfer-math';

const idSchema = z.union([
  z.string().min(1, 'ID is required'),
  z.number().int().positive(),
  z.bigint(),
]);

const optionalIdSchema = z
  .union([z.string().min(1), z.number().int().positive(), z.bigint()])
  .optional()
  .nullable();

const positiveQuantitySchema = z
  .union([z.string(), z.number()])
  .refine(
    (val) => {
      try {
        const d = toTransferDecimal(val);
        return d.isFinite() && d.greaterThan(0);
      } catch {
        return false;
      }
    },
    { message: 'Quantity must be a positive number greater than zero' }
  )
  .transform((val) => toTransferDecimal(val).toFixed(4));

export const TransferPriorityEnum = z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']);

export const TransferStatusEnum = z.enum([
  'DRAFT',
  'SUBMITTED',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'PICKING_IN_PROGRESS',
  'PICKED',
  'PARTIALLY_DISPATCHED',
  'DISPATCHED',
  'IN_TRANSIT',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'DISCREPANCY_UNDER_REVIEW',
  'COMPLETED',
  'CANCELLED',
  'CLOSED_SHORT',
]);

export const CreateTransferItemSchema = z.object({
  inventoryItemId: idSchema,
  sourceLocationId: optionalIdSchema,
  destinationLocationId: optionalIdSchema,
  batchId: optionalIdSchema,
  uomId: idSchema,
  quantityRequested: positiveQuantitySchema,
  notes: z.string().max(1000).optional().nullable(),
});

export const CreateTransferRequestSchema = z
  .object({
    companyId: idSchema,
    sourceWarehouseId: idSchema,
    destinationWarehouseId: idSchema,
    priority: TransferPriorityEnum.default('NORMAL'),
    expectedShipDate: z.string().optional().nullable(),
    expectedArrivalDate: z.string().optional().nullable(),
    reason: z.string().max(1000).optional().nullable(),
    notes: z.string().max(2000).optional().nullable(),
    idempotencyKey: z.string().max(100).optional().nullable(),
    submitImmediately: z.boolean().default(false),
    requestedByEmployeeId: optionalIdSchema,
    items: z
      .array(CreateTransferItemSchema)
      .min(1, 'At least one transfer item is required'),
  })
  .superRefine((data, ctx) => {
    if (String(data.sourceWarehouseId) === String(data.destinationWarehouseId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destinationWarehouseId'],
        message: 'Source warehouse and destination warehouse must be distinct',
      });
    }
  });

export const UpdateTransferDraftSchema = z
  .object({
    transferId: idSchema,
    companyId: idSchema,
    sourceWarehouseId: idSchema.optional(),
    destinationWarehouseId: idSchema.optional(),
    priority: TransferPriorityEnum.optional(),
    expectedShipDate: z.string().optional().nullable(),
    expectedArrivalDate: z.string().optional().nullable(),
    reason: z.string().max(1000).optional().nullable(),
    notes: z.string().max(2000).optional().nullable(),
    items: z.array(CreateTransferItemSchema).min(1).optional(),
    actorEmployeeId: optionalIdSchema,
  })
  .superRefine((data, ctx) => {
    if (
      data.sourceWarehouseId !== undefined &&
      data.destinationWarehouseId !== undefined &&
      String(data.sourceWarehouseId) === String(data.destinationWarehouseId)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['destinationWarehouseId'],
        message: 'Source warehouse and destination warehouse must be distinct',
      });
    }
  });

export const SubmitTransferRequestSchema = z.object({
  transferId: idSchema,
  companyId: idSchema,
  actorEmployeeId: idSchema,
  notes: z.string().max(1000).optional().nullable(),
});

export const ApproveTransferRequestSchema = z.object({
  transferId: idSchema,
  companyId: idSchema,
  approverEmployeeId: idSchema,
  approvalLevel: z.number().int().min(1).default(1),
  comments: z.string().max(1000).optional().nullable(),
  idempotencyKey: z.string().max(100).optional().nullable(),
});

export const RejectTransferRequestSchema = z.object({
  transferId: idSchema,
  companyId: idSchema,
  approverEmployeeId: idSchema,
  rejectionReason: z
    .string()
    .trim()
    .min(3, 'Rejection reason is required (minimum 3 characters)')
    .max(1000),
});

export const ReturnTransferForCorrectionSchema = z.object({
  transferId: idSchema,
  companyId: idSchema,
  approverEmployeeId: idSchema,
  correctionReason: z
    .string()
    .trim()
    .min(3, 'Correction reason is required (minimum 3 characters)')
    .max(1000),
});

export const CancelTransferRequestSchema = z.object({
  transferId: idSchema,
  companyId: idSchema,
  actorEmployeeId: idSchema,
  cancellationReason: z
    .string()
    .trim()
    .min(3, 'Cancellation reason is required (minimum 3 characters)')
    .max(1000),
});

export const CloseRemainingBalanceSchema = z.object({
  transferId: idSchema,
  companyId: idSchema,
  actorEmployeeId: idSchema,
  closureReason: z
    .string()
    .trim()
    .min(3, 'Closure reason is required (minimum 3 characters)')
    .max(1000),
  itemIds: z.array(idSchema).optional(),
});

export const ListTransfersQuerySchema = z.object({
  companyId: idSchema,
  status: z.union([TransferStatusEnum, z.array(TransferStatusEnum)]).optional(),
  priority: TransferPriorityEnum.optional(),
  sourceWarehouseId: optionalIdSchema,
  destinationWarehouseId: optionalIdSchema,
  search: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(200).default(25),
});

export type CreateTransferItemInput = z.infer<typeof CreateTransferItemSchema>;
export type CreateTransferRequestInput = z.infer<typeof CreateTransferRequestSchema>;
export type UpdateTransferDraftInput = z.infer<typeof UpdateTransferDraftSchema>;
export type SubmitTransferRequestInput = z.infer<typeof SubmitTransferRequestSchema>;
export type ApproveTransferRequestInput = z.infer<typeof ApproveTransferRequestSchema>;
export type RejectTransferRequestInput = z.infer<typeof RejectTransferRequestSchema>;
export type ReturnTransferForCorrectionInput = z.infer<typeof ReturnTransferForCorrectionSchema>;
export type CancelTransferRequestInput = z.infer<typeof CancelTransferRequestSchema>;
export type CloseRemainingBalanceInput = z.infer<typeof CloseRemainingBalanceSchema>;
export type ListTransfersQueryInput = z.infer<typeof ListTransfersQuerySchema>;

