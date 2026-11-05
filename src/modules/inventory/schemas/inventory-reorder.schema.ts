/**
 * Inventory Reorder Policies & Fallback Resolution Schemas
 * Feature: 006-inventory-items-tracking
 */

import { z } from 'zod'

export const ReorderPlanningMethodSchema = z.enum(['MIN_MAX', 'MANUAL', 'DYNAMIC'])
export type ReorderPlanningMethod = z.infer<typeof ReorderPlanningMethodSchema>

export const SaveReorderPolicySchema = z
  .object({
    inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
    warehouseId: z.string().nullable().optional(),
    planningMethod: ReorderPlanningMethodSchema.default('MIN_MAX'),
    minStock: z.number().min(0, 'Minimum stock cannot be negative').default(0),
    safetyStock: z.number().min(0, 'Safety stock cannot be negative').default(0),
    reorderPoint: z.number().min(0, 'Reorder point cannot be negative').default(0),
    maxStock: z.number().min(0, 'Maximum stock cannot be negative').default(0),
    reorderQuantity: z.number().gt(0, 'Reorder quantity must be greater than zero').default(1),
    leadTimeDays: z.number().int().min(0, 'Lead time cannot be negative').default(0),
    averageDailyDemand: z.number().min(0, 'Average daily demand cannot be negative').default(0),
    preferredSupplierId: z.string().nullable().optional(),
    changeReason: z.string().max(1000).optional(),
  })
  .refine((data) => data.minStock <= data.reorderPoint, {
    message: 'Minimum stock cannot exceed reorder point',
    path: ['minStock'],
  })
  .refine((data) => data.reorderPoint <= data.maxStock, {
    message: 'Reorder point cannot exceed maximum stock',
    path: ['reorderPoint'],
  })
export type SaveReorderPolicyInput = z.infer<typeof SaveReorderPolicySchema>

export const ResolveReorderPolicyInputSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
})
export type ResolveReorderPolicyInput = z.infer<typeof ResolveReorderPolicyInputSchema>

export const DeleteReorderPolicySchema = z.object({
  policyId: z.string().min(1, 'Policy ID is required'),
  changeReason: z.string().max(1000).optional(),
})
export type DeleteReorderPolicyInput = z.infer<typeof DeleteReorderPolicySchema>

