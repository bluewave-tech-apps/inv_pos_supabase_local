/**
 * Inventory Reorder Policies Types & DTOs
 * Feature: 006-inventory-items-tracking
 */

import type {
  ReorderPlanningMethod,
  SaveReorderPolicyInput,
  ResolveReorderPolicyInput,
  DeleteReorderPolicyInput,
} from '../schemas/inventory-reorder.schema'

export type {
  ReorderPlanningMethod,
  SaveReorderPolicyInput,
  ResolveReorderPolicyInput,
  DeleteReorderPolicyInput,
}

export type ReorderResolutionOrigin = 'WAREHOUSE_OVERRIDE' | 'COMPANY_DEFAULT' | 'UNCONFIGURED'

export interface ReorderPolicyDto {
  id: string
  inventoryItemId: string
  warehouseId: string | null
  warehouseCode: string | null
  warehouseName: string | null
  planningMethod: ReorderPlanningMethod
  minStock: number
  safetyStock: number
  reorderPoint: number
  maxStock: number
  reorderQuantity: number
  leadTimeDays: number
  averageDailyDemand: number
  preferredSupplierId: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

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
  dynamicSuggestedReorderPoint: number | null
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
  previousValues: Record<string, any> | null
  newValues: Record<string, any>
  changedByEmployeeName: string | null
  changeReason: string | null
  createdAt: string
}

