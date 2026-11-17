/**
 * Zod Schemas for Stock Count Automation Rules & Scheduled Cycle Counting
 * Feature: 019-stock-count-management (T059)
 */

import { z } from 'zod';

export const CountAutomationTriggerTypeEnum = z.enum([
  'SCHEDULED_RECURRING',
  'ABC_CLASSIFICATION',
  'REPEATED_ADJUSTMENT_TRIGGER',
  'HIGH_VALUE_MOVEMENT_TRIGGER',
  'SAFETY_STOCK_VIOLATION_TRIGGER',
]);

export const CreateAutomationRuleSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  name: z.string().min(3, 'Rule name must be at least 3 characters'),
  description: z.string().optional().nullable(),
  triggerType: CountAutomationTriggerTypeEnum,
  planId: z.string().uuid('Valid plan ID is required'),
  targetWarehouseId: z.string().min(1, 'Target warehouse is required'),
  cronSchedule: z.string().optional().nullable(),
  conditions: z.record(z.string(), z.any()).optional().default({}),
  isActive: z.boolean().default(true),
});

export type CreateAutomationRuleInput = z.infer<typeof CreateAutomationRuleSchema>;

export const UpdateAutomationRuleSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(3).optional(),
  description: z.string().optional().nullable(),
  cronSchedule: z.string().optional().nullable(),
  conditions: z.record(z.string(), z.any()).optional(),
  isActive: z.boolean().optional(),
});

export type UpdateAutomationRuleInput = z.infer<typeof UpdateAutomationRuleSchema>;

export const ExecuteRuleSchema = z.object({
  ruleId: z.string().uuid(),
  forceRun: z.boolean().optional().default(false),
});

export type ExecuteRuleInput = z.infer<typeof ExecuteRuleSchema>;
