/**
 * Stock Count Sessions Lifecycle Interface Contracts & Zod Schemas
 * Feature: 019-stock-count-management
 */

import { z } from 'zod';
import { InventoryCountTypeEnum, StockCountLockModeEnum } from './count-plans.contract';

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

export const CreateCountSessionSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  planId: z.string().uuid().optional(),
  name: z.string().min(3).max(150),
  countType: InventoryCountTypeEnum,
  lockMode: StockCountLockModeEnum.default('SOFT_LOCK'),
  isBlindCount: z.boolean().default(true),
  scheduledStartDate: z.string().datetime().optional(),
  scheduledEndDate: z.string().datetime().optional(),
  supervisorEmployeeId: z.string().optional(),
  notes: z.string().optional(),
  scopes: z.array(
    z.object({
      locationId: z.string().optional(),
      categoryId: z.string().optional(),
      productId: z.string().optional(),
      variantId: z.string().optional(),
      batchId: z.string().optional(),
    })
  ).optional(),
});

export const TransitionSessionStatusSchema = z.object({
  sessionId: z.string().uuid(),
  targetStatus: StockCountSessionStatusEnum,
  reason: z.string().min(5, 'Reason is mandatory for status transitions'),
  notes: z.string().optional(),
});

export type CreateCountSessionInput = z.infer<typeof CreateCountSessionSchema>;
export type TransitionSessionStatusInput = z.infer<typeof TransitionSessionStatusSchema>;

export interface CountSessionSummaryDTO {
  id: string;
  sessionNumber: string;
  name: string;
  warehouseId: string;
  warehouseName: string;
  warehouseCode: string;
  countType: z.infer<typeof InventoryCountTypeEnum>;
  lockMode: z.infer<typeof StockCountLockModeEnum>;
  status: z.infer<typeof StockCountSessionStatusEnum>;
  isBlindCount: boolean;
  scheduledStartDate?: string | null;
  scheduledEndDate?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  totalItemsCounted: number;
  discrepantItemsCount: number;
  totalVarianceQuantity: string;
  totalVarianceValue: string;
  lockStatus?: 'ACTIVE' | 'RELEASED' | 'NONE';
  supervisorName?: string | null;
  createdAt: string;
}
