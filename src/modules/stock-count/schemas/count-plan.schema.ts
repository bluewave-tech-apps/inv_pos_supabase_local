/**
 * Stock Count Plans Validation Schemas
 * Feature: 019-stock-count-management (T012)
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

export const CountPlanScopeInputSchema = z.object({
  warehouseId: z.string().min(1, 'Warehouse is required'),
  scopeType: z.string().optional().nullable(),
  zoneId: z.string().optional().nullable(),
  locationId: z.string().optional().nullable(),
  categoryId: z.string().optional().nullable(),
  productId: z.string().optional().nullable(),
  variantId: z.string().optional().nullable(),
});

export const CreateCountPlanSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  name: z.string().min(3, 'Plan name must be at least 3 characters').max(150),
  description: z.string().optional().nullable(),
  countType: InventoryCountTypeEnum,
  defaultLockMode: StockCountLockModeEnum.default('SOFT_LOCK'),
  isBlindCount: z.boolean().default(true),
  varianceThresholdQty: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid positive decimal').optional().nullable(),
  varianceThresholdPct: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Must be a valid percentage').optional().nullable(),
  varianceThresholdVal: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid positive decimal').optional().nullable(),
  recountThresholdPct: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Must be a valid percentage').optional().nullable(),
  recountThresholdVal: z.string().regex(/^\d+(\.\d{1,4})?$/, 'Must be a valid positive decimal').optional().nullable(),
  requireSegregation: z.boolean().default(true),
  cronSchedule: z.string().max(100).optional().nullable(),
  scopes: z.array(CountPlanScopeInputSchema).min(1, 'At least one operational scope is required'),
});

export const UpdateCountPlanSchema = CreateCountPlanSchema.partial().extend({
  id: z.string().uuid(),
  isActive: z.boolean().optional(),
});

export type CreateCountPlanInput = z.input<typeof CreateCountPlanSchema>;
export type UpdateCountPlanInput = z.input<typeof UpdateCountPlanSchema>;
export type CountPlanScopeInput = z.input<typeof CountPlanScopeInputSchema>;
