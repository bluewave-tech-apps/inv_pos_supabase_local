/**
 * Stock Reconciliation & Discrepancy Auditing Validation Schemas
 * Feature: 007-stock-balance-engine (US8 / T053)
 */

import { z } from 'zod';
import type { ReconciliationStatus } from '../types/stock-balance.types';

export const ReconciliationStatusSchema = z.enum([
  'IN_PROGRESS',
  'BALANCED',
  'DISCREPANCY_DETECTED',
  'RESOLVED',
  'CANCELLED',
]);

export type ReconciliationStatusType = z.infer<typeof ReconciliationStatusSchema>;

export const StartReconciliationRequestSchema = z.object({
  companyId: z.string().optional(),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  inventoryItemIds: z.array(z.string()).optional(),
  notes: z.string().max(500).optional(),
});

export type StartReconciliationRequestDTO = z.infer<typeof StartReconciliationRequestSchema>;

export const RecordPhysicalCountInputSchema = z.object({
  reconciliationLineId: z.string().min(1),
  physicalCountedQty: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Count must have up to 4 decimal places'),
  notes: z.string().max(200).optional(),
});

export type RecordPhysicalCountInputDTO = z.infer<typeof RecordPhysicalCountInputSchema>;

export const SubmitReconciliationCountsRequestSchema = z.object({
  reconciliationId: z.string().min(1),
  counts: z.array(RecordPhysicalCountInputSchema).min(1, 'At least one count entry is required'),
});

export type SubmitReconciliationCountsRequestDTO = z.infer<typeof SubmitReconciliationCountsRequestSchema>;

export const ApproveReconciliationAdjustmentRequestSchema = z.object({
  reconciliationId: z.string().min(1),
  idempotencyKey: z.string().min(8).max(128),
  approvalNotes: z.string().min(3, 'Approval notes must be at least 3 characters').max(500),
});

export type ApproveReconciliationAdjustmentRequestDTO = z.infer<typeof ApproveReconciliationAdjustmentRequestSchema>;
