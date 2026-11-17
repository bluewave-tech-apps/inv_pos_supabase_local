/**
 * Zod Schemas for Stock Count Approval & Adjustment Posting
 * Feature: 019-stock-count-management (T052)
 */

import { z } from 'zod';

export const SubmitForApprovalSchema = z.object({
  sessionId: z.string().uuid(),
  notes: z.string().optional(),
});

export type SubmitForApprovalInput = z.infer<typeof SubmitForApprovalSchema>;

export const ApproveCountSessionSchema = z.object({
  sessionId: z.string().uuid(),
  notes: z.string().optional(),
  approvalTier: z.number().int().min(1).max(3).default(1),
});

export type ApproveCountSessionInput = z.infer<typeof ApproveCountSessionSchema>;

export const RejectCountSessionSchema = z.object({
  sessionId: z.string().uuid(),
  reason: z.string().min(3, 'Rejection reason must be at least 3 characters'),
});

export type RejectCountSessionInput = z.infer<typeof RejectCountSessionSchema>;

export const PostAdjustmentsSchema = z.object({
  sessionId: z.string().uuid(),
  idempotencyKey: z.string().min(5, 'Idempotency key is required'),
  notes: z.string().optional(),
});

export type PostAdjustmentsInput = z.infer<typeof PostAdjustmentsSchema>;
