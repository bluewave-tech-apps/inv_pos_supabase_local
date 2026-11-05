/**
 * Inventory Reorder Policies & Fallback Resolution API Contract
 * Feature: 006-inventory-items-tracking
 */

import { z } from 'zod'

export const ReorderPlanningMethodSchema = z.enum(['MIN_MAX', 'MANUAL', 'DYNAMIC'])
export type ReorderPlanningMethod = z.infer<typeof ReorderPlanningMethodSchema>

export const SaveReorderPolicySchema = z
  .object({
    inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
    warehouseId: z.string().nullable().optional(), // null or omitted = Company Default Policy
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
  .refine(
    (data) => data.minStock <= data.reorderPoint,
    {
      message: 'Minimum stock cannot exceed reorder point',
      path: ['minStock'],
    }
  )
  .refine(
    (data) => data.reorderPoint <= data.maxStock,
    {
      message: 'Reorder point cannot exceed maximum stock',
      path: ['reorderPoint'],
    }
  )
export type SaveReorderPolicyInput = z.infer<typeof SaveReorderPolicySchema>

export const ResolveReorderPolicyInputSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
})
export type ResolveReorderPolicyInput = z.infer<typeof ResolveReorderPolicyInputSchema>

export type ReorderResolutionOrigin = 'WAREHOUSE_OVERRIDE' | 'COMPANY_DEFAULT' | 'UNCONFIGURED'

export interface ResolvedReorderPolicyDto {
  inventoryItemId: string
  warehouseId: string
  resolutionOrigin: ReorderResolutionOrigin
  policyId: string | null
  planningMethod: ReorderPlanningMethod | null
  minStock: number | null
  safetyStock: number | null
  reorderPoint: number | null
  maxStock: number | null
  reorderQuantity: number | null
  leadTimeDays: number | null
  averageDailyDemand: number | null
  preferredSupplierId: string | null
  isConfigured: boolean
}

export interface ReorderPolicyHistoryEntryDto {
  id: string
  policyId: string
  inventoryItemId: string
  warehouseId: string | null
  warehouseName: string | null
  changeType: string
  previousValues: Record<string, unknown> | null
  newValues: Record<string, unknown>
  changedByEmployeeName: string | null
  changeReason: string | null
  createdAt: string
}

