/**
 * Inventory Item Warehouse Settings Types & DTOs
 * Feature: 006-inventory-items-tracking
 */

import type {
  AssignWarehouseItemInput,
  UpdateWarehouseCapabilitiesInput,
  SetDefaultWarehouseInput,
  RemoveWarehouseAssignmentInput,
} from '../schemas/inventory-warehouse.schema'

export type {
  AssignWarehouseItemInput,
  UpdateWarehouseCapabilitiesInput,
  SetDefaultWarehouseInput,
  RemoveWarehouseAssignmentInput,
}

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

