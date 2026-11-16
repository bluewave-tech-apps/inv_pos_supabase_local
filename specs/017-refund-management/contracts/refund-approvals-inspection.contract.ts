/**
 * API & Service Contracts: Approvals, Physical Receiving, Inspection, Dispositions & Exchanges
 * Feature: 017-refund-management
 * Endpoints:
 *   POST /api/refunds/:id/approve
 *   POST /api/refunds/:id/reject
 *   POST /api/refunds/:id/receive
 *   POST /api/refunds/:id/inspect
 *   POST /api/refunds/:id/dispositions
 *   POST /api/refunds/:id/exchange
 */

import { z } from 'zod';

export const ApproveRefundSchema = z.object({
  approvalLevel: z.number().int().min(1).default(1),
  comments: z.string().max(1000).optional().nullable(),
  pinOverrideToken: z.string().optional(), // For POS supervisor inline approval
});

export const RejectRefundSchema = z.object({
  approvalLevel: z.number().int().min(1).default(1),
  comments: z.string().min(3).max(1000),
});

export const ReceiveRefundItemsSchema = z.object({
  warehouseId: z.string().min(1),
  items: z
    .array(
      z.object({
        refundItemId: z.string().min(1),
        receivedQuantity: z.string().refine((v) => Number(v) > 0, 'Received quantity must be > 0'),
        batchId: z.string().optional().nullable(),
        serialNumbers: z.array(z.string()).optional(),
        notes: z.string().max(500).optional().nullable(),
      })
    )
    .min(1),
});

export const InspectRefundItemsSchema = z.object({
  warehouseId: z.string().min(1),
  inspections: z
    .array(
      z.object({
        refundItemId: z.string().min(1),
        inspectionStatus: z.enum(['PASSED', 'FAILED', 'PARTIAL']),
        productCondition: z.enum([
          'GOOD',
          'DAMAGED',
          'DEFECTIVE',
          'QUARANTINE',
          'EXPIRED',
          'MISSING_PARTS',
        ]),
        inspectedQuantity: z.string().refine((v) => Number(v) > 0, 'Inspected quantity must be > 0'),
        verifiedSerialNumbers: z.array(z.string()).optional(),
        verifiedBatchId: z.string().optional().nullable(),
        inspectionNotes: z.string().max(1000).optional().nullable(),
      })
    )
    .min(1),
});

export const DispositionTypeSchema = z.enum([
  'RESTOCK',
  'QUARANTINE',
  'DAMAGED',
  'SCRAP',
  'RETURN_TO_SUPPLIER',
  'HOLD',
]);

export const RecordDispositionsSchema = z.object({
  dispositions: z
    .array(
      z.object({
        refundItemId: z.string().min(1),
        warehouseId: z.string().min(1),
        warehouseLocationId: z.string().optional().nullable(),
        dispositionType: DispositionTypeSchema,
        quantity: z.string().refine((v) => Number(v) > 0, 'Disposition quantity must be > 0'),
        batchId: z.string().optional().nullable(),
        serialNumbers: z.array(z.string()).optional(),
        supplierId: z.string().optional().nullable(), // Required when dispositionType = RETURN_TO_SUPPLIER
        notes: z.string().max(1000).optional().nullable(),
      })
    )
    .min(1),
});

export const ExecuteExchangeSchema = z.object({
  replacementWarehouseId: z.string().min(1),
  replacementItems: z
    .array(
      z.object({
        inventoryItemId: z.string().min(1),
        unitOfMeasureId: z.string().min(1),
        quantity: z.string().refine((v) => Number(v) > 0),
        batchId: z.string().optional().nullable(),
      })
    )
    .min(1),
  netSettlementMethod: z
    .enum(['CASH', 'CARD', 'BANK_TRANSFER', 'MOBILE_WALLET', 'STORE_CREDIT', 'GIFT_CARD', 'OTHER'])
    .optional(),
  idempotencyKey: z.string().min(8).max(128),
});
