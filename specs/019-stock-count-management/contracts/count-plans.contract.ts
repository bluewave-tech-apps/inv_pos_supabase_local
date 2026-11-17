/**
 * Stock Count Plans Interface Contracts & Zod Schemas
 * Feature: 019-stock-count-management
 */

import { z } from 'zod';

export const InventoryCountTypeEnum = z.enum([
  'FULL_PHYSICAL',
  'PARTIAL',
  'CYCLE',
  'SURPRISE',
  'LOCATION',
  'BATCH',
  'SERIAL',
]);

export const StockCountLockModeEnum = z.enum([
  'HARD_FREEZE',
  'SOFT_LOCK',
  'SNAPSHOT_COUNT',
]);

export const CreateCountPlanSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  name: z.string().min(3, 'Plan name must be at least 3 characters').max(150),
  description: z.string().optional(),
  countType: InventoryCountTypeEnum,
  defaultLockMode: StockCountLockModeEnum.default('SOFT_LOCK'),
  isBlindCount: z.boolean().default(true),
  varianceThresholdQty: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  varianceThresholdPct: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(),
  varianceThresholdVal: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  recountThresholdPct: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(),
  recountThresholdVal: z.string().regex(/^\d+(\.\d{1,4})?$/).optional(),
  requireSegregation: z.boolean().default(true),
  cronSchedule: z.string().max(100).optional(),
  scopes: z.array(
    z.object({
      warehouseId: z.string().min(1),
      zoneId: z.string().optional(),
      locationId: z.string().optional(),
      categoryId: z.string().optional(),
      productId: z.string().optional(),
      variantId: z.string().optional(),
    })
  ).min(1, 'At least one operational scope is required'),
});

export const UpdateCountPlanSchema = CreateCountPlanSchema.partial().extend({
  id: z.string().uuid(),
  isActive: z.boolean().optional(),
});

export type CreateCountPlanInput = z.infer<typeof CreateCountPlanSchema>;
export type UpdateCountPlanInput = z.infer<typeof UpdateCountPlanSchema>;

export interface CountPlanDTO {
  id: string;
  companyId: string;
  planNumber: string;
  name: string;
  description?: string | null;
  countType: z.infer<typeof InventoryCountTypeEnum>;
  defaultLockMode: z.infer<typeof StockCountLockModeEnum>;
  isBlindCount: boolean;
  varianceThresholdQty?: string | null;
  varianceThresholdPct?: string | null;
  varianceThresholdVal?: string | null;
  recountThresholdPct?: string | null;
  recountThresholdVal?: string | null;
  requireSegregation: boolean;
  cronSchedule?: string | null;
  isActive: boolean;
  scopesCount: number;
  activeSessionsCount: number;
  createdAt: string;
  updatedAt: string;
}
