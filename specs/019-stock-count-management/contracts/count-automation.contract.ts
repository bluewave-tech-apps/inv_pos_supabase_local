/**
 * Stock Count Automation Rules Interface Contracts & Zod Schemas
 * Feature: 019-stock-count-management
 */

import { z } from 'zod';

export const CountAutomationTriggerTypeEnum = z.enum([
  'SCHEDULED_RECURRING',
  'ABC_CLASSIFICATION',
  'REPEATED_ADJUSTMENT_TRIGGER',
  'HIGH_VALUE_MOVEMENT_TRIGGER',
  'SAFETY_STOCK_VIOLATION_TRIGGER',
]);

export const CreateCountAutomationRuleSchema = z.object({
  companyId: z.string().min(1),
  name: z.string().min(3).max(150),
  description: z.string().optional(),
  triggerType: CountAutomationTriggerTypeEnum,
  planId: z.string().uuid('Target Count Plan is required'),
  targetWarehouseId: z.string().min(1),
  cronSchedule: z.string().max(100).optional(),
  conditions: z.record(z.string(), z.any()),
  isActive: z.boolean().default(true),
});

export type CreateCountAutomationRuleInput = z.infer<typeof CreateCountAutomationRuleSchema>;

export interface CountAutomationRuleDTO {
  id: string;
  name: string;
  description?: string | null;
  triggerType: z.infer<typeof CountAutomationTriggerTypeEnum>;
  planId: string;
  planName: string;
  targetWarehouseId: string;
  targetWarehouseName: string;
  cronSchedule?: string | null;
  isActive: boolean;
  lastRunAt?: string | null;
  lastRunStatus?: 'SUCCESS' | 'FAILED' | 'SKIPPED';
  generatedSessionsCount: number;
}
