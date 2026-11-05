/**
 * Inventory Item Warehouse Settings Validation Schemas
 * Feature: 006-inventory-items-tracking
 */

import { z } from 'zod'

export const AssignWarehouseItemSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  targetBranchId: z.string().optional(),
  isDefault: z.boolean().default(false),
  isReceivingAllowed: z.boolean().default(true),
  isIssuingAllowed: z.boolean().default(true),
  isTransferAllowed: z.boolean().default(true),
  isPurchasingAllowed: z.boolean().default(true),
  notes: z.string().max(1000).optional(),
})
export type AssignWarehouseItemInput = z.infer<typeof AssignWarehouseItemSchema>

export const UpdateWarehouseCapabilitiesSchema = z.object({
  assignmentId: z.string().min(1, 'Assignment ID is required'),
  isReceivingAllowed: z.boolean().optional(),
  isIssuingAllowed: z.boolean().optional(),
  isTransferAllowed: z.boolean().optional(),
  isPurchasingAllowed: z.boolean().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().max(1000).nullable().optional(),
})
export type UpdateWarehouseCapabilitiesInput = z.infer<typeof UpdateWarehouseCapabilitiesSchema>

export const SetDefaultWarehouseSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
})
export type SetDefaultWarehouseInput = z.infer<typeof SetDefaultWarehouseSchema>

export const RemoveWarehouseAssignmentSchema = z.object({
  assignmentId: z.string().min(1, 'Assignment ID is required'),
  reason: z.string().max(500).optional(),
})
export type RemoveWarehouseAssignmentInput = z.infer<typeof RemoveWarehouseAssignmentSchema>

