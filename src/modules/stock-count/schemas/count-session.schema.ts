/**
 * Stock Count Sessions Validation Schemas & State Transition Rules
 * Feature: 019-stock-count-management (T012)
 */

import { z } from 'zod';
import { InventoryCountTypeEnum, StockCountLockModeEnum } from './count-plan.schema';

export const StockCountSessionStatusEnum = z.enum([
  'DRAFT',
  'SCHEDULED',
  'RELEASED',
  'IN_PROGRESS',
  'PAUSED',
  'COUNT_COMPLETED',
  'UNDER_REVIEW',
  'RECOUNT_REQUIRED',
  'PENDING_APPROVAL',
  'APPROVED',
  'POSTED',
  'CLOSED',
  'CANCELLED',
  'REJECTED',
]);

export const CountSessionScopeInputSchema = z.object({
  warehouseId: z.string().optional().nullable(),
  scopeType: z.string().optional().nullable(),
  locationId: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  productId: z.string().optional().nullable(),
  variantId: z.string().optional().nullable(),
  batchId: z.string().optional().nullable(),
});

export const CreateCountSessionSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  planId: z.string().uuid().optional().nullable(),
  name: z.string().min(3, 'Session name must be at least 3 characters').max(150),
  countType: InventoryCountTypeEnum,
  lockMode: StockCountLockModeEnum.default('SOFT_LOCK'),
  isBlindCount: z.boolean().default(true),
  scheduledStartDate: z.string().datetime().optional().nullable(),
  scheduledEndDate: z.string().datetime().optional().nullable(),
  supervisorEmployeeId: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  scopes: z.array(CountSessionScopeInputSchema).optional(),
});

export const TransitionSessionStatusSchema = z.object({
  sessionId: z.string().uuid('Valid Session ID is required'),
  targetStatus: StockCountSessionStatusEnum,
  reason: z.string().min(3, 'Reason is mandatory for status transitions'),
  notes: z.string().optional().nullable(),
  actorEmployeeId: z.string().optional().nullable(),
});

export type CreateCountSessionInput = z.input<typeof CreateCountSessionSchema>;
export type TransitionSessionStatusInput = z.input<typeof TransitionSessionStatusSchema>;
export type CountSessionScopeInput = z.input<typeof CountSessionScopeInputSchema>;

/**
 * Valid state machine transitions map
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['SCHEDULED', 'RELEASED', 'CANCELLED'],
  SCHEDULED: ['RELEASED', 'CANCELLED'],
  RELEASED: ['IN_PROGRESS', 'CANCELLED', 'PAUSED', 'PENDING_APPROVAL'],
  IN_PROGRESS: ['PAUSED', 'COUNT_COMPLETED', 'PENDING_APPROVAL', 'UNDER_REVIEW', 'CANCELLED'],
  PAUSED: ['IN_PROGRESS', 'CANCELLED'],
  COUNT_COMPLETED: ['UNDER_REVIEW', 'IN_PROGRESS', 'PENDING_APPROVAL'],
  UNDER_REVIEW: ['RECOUNT_REQUIRED', 'PENDING_APPROVAL', 'COUNT_COMPLETED'],
  RECOUNT_REQUIRED: ['IN_PROGRESS', 'PENDING_APPROVAL'],
  PENDING_APPROVAL: ['APPROVED', 'REJECTED', 'UNDER_REVIEW'],
  APPROVED: ['POSTED'],
  POSTED: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
  REJECTED: ['UNDER_REVIEW', 'CANCELLED', 'RECOUNT_REQUIRED', 'IN_PROGRESS'],
};

export function isValidSessionTransition(currentStatus: string, targetStatus: string): boolean {
  const allowed = ALLOWED_STATUS_TRANSITIONS[currentStatus];
  return !!allowed && allowed.includes(targetStatus);
}
