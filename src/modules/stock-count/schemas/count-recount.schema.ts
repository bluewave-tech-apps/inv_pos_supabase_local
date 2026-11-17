/**
 * Zod Schemas for Stock Count Recounts & Discrepancy Investigations
 * Feature: 019-stock-count-management (T045)
 */

import { z } from 'zod';

export const RequestRecountSchema = z.object({
  varianceId: z.string().uuid(),
  countSessionId: z.string().uuid(),
  assigneeEmployeeId: z.string().min(1, 'Assignee employee is required'),
  recountReason: z.string().min(3, 'Recount reason must be at least 3 characters'),
  isBlindRecount: z.boolean().default(true),
  roundNumber: z.number().int().min(2).default(2),
});

export type RequestRecountInput = z.infer<typeof RequestRecountSchema>;

export const ResolveRecountSchema = z.object({
  recountId: z.string().uuid(),
  resolutionReason: z.string().min(3, 'Resolution reason must be at least 3 characters'),
  selectedRound: z.number().int().min(1).default(2),
});

export type ResolveRecountInput = z.infer<typeof ResolveRecountSchema>;

export const LogVarianceInvestigationSchema = z.object({
  varianceId: z.string().uuid(),
  investigationStatus: z.enum([
    'PENDING',
    'INVESTIGATING',
    'RESOLVED_NORMAL',
    'RESOLVED_SHRINKAGE',
    'RESOLVED_DATA_ERROR',
  ]),
  investigationNotes: z.string().min(3, 'Investigation notes must be at least 3 characters'),
  resolutionReason: z.string().optional(),
});

export type LogVarianceInvestigationInput = z.infer<typeof LogVarianceInvestigationSchema>;
