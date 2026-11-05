/**
 * Stock Reconciliations API Interface & DTO Contracts
 * Cycle counts, automated ledger-to-balance audits, and authorized adjustments.
 * 
 * Branch: 007-stock-balance-engine
 */

import { z } from 'zod';

export const ReconciliationStatusSchema = z.enum([
  'IN_PROGRESS',
  'BALANCED',
  'DISCREPANCY_DETECTED',
  'RESOLVED',
  'CANCELLED',
]);
export type ReconciliationStatus = z.infer<typeof ReconciliationStatusSchema>;

export const StartReconciliationRequestSchema = z.object({
  companyId: z.string().min(1),
  warehouseId: z.string().min(1),
  inventoryItemIds: z.array(z.string()).optional(), // Optional item filter (e.g. ABC cycle counting)
  notes: z.string().max(500).optional(),
});
export type StartReconciliationRequest = z.infer<typeof StartReconciliationRequestSchema>;

export const RecordPhysicalCountInputSchema = z.object({
  reconciliationLineId: z.string().min(1),
  physicalCountedQty: z.string().regex(/^\d+(\.\d{1,4})?$/),
  notes: z.string().max(200).optional(),
});
export type RecordPhysicalCountInput = z.infer<typeof RecordPhysicalCountInputSchema>;

export const SubmitReconciliationCountsRequestSchema = z.object({
  reconciliationId: z.string().min(1),
  counts: z.array(RecordPhysicalCountInputSchema).min(1),
});
export type SubmitReconciliationCountsRequest = z.infer<typeof SubmitReconciliationCountsRequestSchema>;

export const ApproveReconciliationAdjustmentRequestSchema = z.object({
  reconciliationId: z.string().min(1),
  idempotencyKey: z.string().min(8).max(128),
  approvalNotes: z.string().min(3).max(500),
});
export type ApproveReconciliationAdjustmentRequest = z.infer<typeof ApproveReconciliationAdjustmentRequestSchema>;

export interface ReconciliationLineDTO {
  id: string;
  inventoryItemId: string;
  inventoryCode: string;
  itemName: string;
  locationId?: string | null;
  locationCode?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
  stockStatus: string;
  balanceOnHand: string;
  ledgerCalculatedOnHand: string;
  physicalCountedQty?: string | null;
  varianceQuantity: string;
  hasVariance: boolean;
  isResolved: boolean;
}

export interface ReconciliationDTO {
  id: string;
  companyId: string;
  reconciliationNumber: string;
  warehouseId: string;
  warehouseName: string;
  reconciliationDate: string;
  status: ReconciliationStatus;
  totalItemsChecked: number;
  discrepantItemsCount: number;
  executedByEmployeeName?: string | null;
  approvedByEmployeeName?: string | null;
  resolvedTransactionId?: string | null;
  notes?: string | null;
  createdAt: string;
  lines: ReconciliationLineDTO[];
}

export interface IStockReconciliationService {
  /**
   * Run automated mathematical reconciliation comparing stock_balances to SUM(ledger)
   */
  startReconciliation(request: StartReconciliationRequest, actorEmployeeId?: string): Promise<ReconciliationDTO>;

  /**
   * Record physical inventory cycle count quantities against reconciliation lines
   */
  submitPhysicalCounts(request: SubmitReconciliationCountsRequest, actorEmployeeId?: string): Promise<ReconciliationDTO>;

  /**
   * Formally approve and post an authorized STOCK_RECONCILIATION adjustment transaction
   */
  approveAndPostAdjustment(request: ApproveReconciliationAdjustmentRequest, actorEmployeeId?: string): Promise<ReconciliationDTO>;
}

