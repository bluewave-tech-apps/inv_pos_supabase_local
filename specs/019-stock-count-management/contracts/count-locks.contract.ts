/**
 * Scope-Based POS Operational Locks Interface Contracts & Zod Schemas
 * Feature: 019-stock-count-management
 */

import { z } from 'zod';
import { StockCountLockModeEnum } from './count-plans.contract';

export const EvaluateLockRequestSchema = z.object({
  companyId: z.string().min(1),
  warehouseId: z.string().min(1),
  locationId: z.string().optional().nullable(),
  inventoryItemId: z.string().optional().nullable(),
});

export const EmergencyLockReleaseSchema = z.object({
  lockId: z.string().uuid(),
  sessionId: z.string().uuid(),
  reason: z.string().min(10, 'Comprehensive audit reason required for emergency release'),
  emergencyNotes: z.string().optional(),
});

export type EvaluateLockRequestInput = z.infer<typeof EvaluateLockRequestSchema>;
export type EmergencyLockReleaseInput = z.infer<typeof EmergencyLockReleaseSchema>;

export interface OperationalLockEvaluationResult {
  isLocked: boolean;
  lockMode?: 'HARD_FREEZE' | 'SOFT_LOCK' | 'SNAPSHOT_COUNT';
  sessionId?: string;
  sessionNumber?: string;
  warehouseId?: string;
  warehouseName?: string;
  affectedScopeType: 'WAREHOUSE' | 'LOCATION' | 'ITEM';
  actionPermitted: boolean;
  requiresSupervisorOverride: boolean;
  blockReason?: string;
}

export interface ActivePosLockNotificationDTO {
  sessionId: string;
  sessionNumber: string;
  warehouseId: string;
  warehouseName: string;
  countType: string;
  lockMode: 'HARD_FREEZE' | 'SOFT_LOCK' | 'SNAPSHOT_COUNT';
  startedAt: string;
  expectedCompletion?: string | null;
  restrictedOperations: string[];
}
