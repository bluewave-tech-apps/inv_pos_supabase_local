/**
 * Stock Count Approvals & Adjustment Posting Interface Contracts
 * Feature: 019-stock-count-management
 */

import { z } from 'zod';

export const ApproveCountSessionSchema = z.object({
  sessionId: z.string().uuid(),
  notes: z.string().optional(),
  overrideThresholdReason: z.string().optional(),
});

export const RejectCountSessionSchema = z.object({
  sessionId: z.string().uuid(),
  reason: z.string().min(10, 'Rejection reason is required'),
});

export const PostCountAdjustmentSchema = z.object({
  sessionId: z.string().uuid(),
  idempotencyKey: z.string().min(10),
  dispositionNotes: z.string().optional(),
});

export type ApproveCountSessionInput = z.infer<typeof ApproveCountSessionSchema>;
export type RejectCountSessionInput = z.infer<typeof RejectCountSessionSchema>;
export type PostCountAdjustmentInput = z.infer<typeof PostCountAdjustmentSchema>;

export interface PostCountAdjustmentResult {
  success: boolean;
  sessionId: string;
  adjustmentTransactionId: string;
  adjustmentTransactionNumber: string;
  idempotentReplay: boolean;
  postedAt: string;
  affectedBalancesCount: number;
  ledgerEntriesCount: number;
  totalSurplusQuantity: string;
  totalShortageQuantity: string;
  netAdjustmentValue: string;
}
