/**
 * Scope-Based Operational Locks Validation Schemas
 * Feature: 019-stock-count-management (T020)
 */

import { z } from 'zod';
import { StockCountLockModeEnum } from './count-plan.schema';

export const EvaluateLockRequestSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  locationId: z.string().optional().nullable(),
  inventoryItemId: z.string().optional().nullable(),
});

export const EmergencyLockReleaseSchema = z.object({
  lockId: z.string().uuid('Valid Lock ID is required'),
  sessionId: z.string().uuid('Valid Session ID is required'),
  reason: z.string().min(10, 'Comprehensive audit reason required for emergency release (minimum 10 characters)'),
  emergencyNotes: z.string().optional().nullable(),
  releasedByEmployeeId: z.string().optional().nullable(),
});

export const SupervisorLockOverrideSchema = z.object({
  lockId: z.string().uuid(),
  supervisorEmployeeId: z.string().min(1),
  overrideReason: z.string().min(5),
});

export type EvaluateLockRequestInput = z.infer<typeof EvaluateLockRequestSchema>;
export type EmergencyLockReleaseInput = z.infer<typeof EmergencyLockReleaseSchema>;
export type SupervisorLockOverrideInput = z.infer<typeof SupervisorLockOverrideSchema>;
