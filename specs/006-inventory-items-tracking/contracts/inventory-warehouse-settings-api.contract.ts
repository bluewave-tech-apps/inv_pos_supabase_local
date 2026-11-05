/**
 * Inventory Item Warehouse Settings & Assignments API Contract
 * Feature: 006-inventory-items-tracking
 */

import { z } from 'zod'

export const AssignWarehouseItemSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  isDefault: z.boolean().default(false),
  isReceivingAllowed: z.boolean().default(true),
  isIssuingAllowed: z.boolean().default(true),
  isTransferAllowed: z.boolean().default(true),
  isPurchasingAllowed: z.boolean().default(true),
  notes: z.string().max(1000).optional(),
})
export type AssignWarehouseItemInput = z.infer<typeof AssignWarehouseItemSchema>

export const UpdateWarehouseCapabilitiesSchema = z.object({
  isReceivingAllowed: z.boolean().optional(),
  isIssuingAllowed: z.boolean().optional(),
  isTransferAllowed: z.boolean().optional(),
  isPurchasingAllowed: z.boolean().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().max(1000).optional(),
})
export type UpdateWarehouseCapabilitiesInput = z.infer<typeof UpdateWarehouseCapabilitiesSchema>

export const SetDefaultWarehouseSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
})
export type SetDefaultWarehouseInput = z.infer<typeof SetDefaultWarehouseSchema>

export interface InventoryItemWarehouseAssignmentDto {
  id: string
  inventoryItemId: string
  warehouseId: string
  warehouseCode: string
  warehouseName: string
  branchId: string
  branchName: string
  isCentral: boolean
  isDefault: boolean
  isReceivingAllowed: boolean
  isIssuingAllowed: boolean
  isTransferAllowed: boolean
  isPurchasingAllowed: boolean
  isActive: boolean
  notes: string | null
  createdAt: string
  updatedAt: string
}

