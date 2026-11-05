/**
 * Inventory Storage Constraints & 3-Tier Hierarchy Resolution Types
 * Feature: 006-inventory-items-tracking (US4 / T036)
 */

import type { StorageConstraintScope } from '../schemas/inventory-storage.schema'

export interface StorageConstraintDto {
  id: string
  inventoryItemId: string
  warehouseId: string | null
  warehouseCode: string | null
  warehouseName: string | null
  locationId: string | null
  locationCode: string | null
  locationName: string | null
  scope: StorageConstraintScope
  minStorageQty: number | null
  maxStorageQty: number | null
  maxWeight: number | null
  maxStackHeight: number | null
  minTemperature: number | null
  maxTemperature: number | null
  minHumidity: number | null
  maxHumidity: number | null
  specialHandlingNotes: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface ResolvedStorageConstraintsDto {
  inventoryItemId: string
  warehouseId: string
  locationId: string | null
  effectiveScope: StorageConstraintScope
  minStorageQty: number | null
  maxStorageQty: number | null
  maxWeight: number | null
  maxStackHeight: number | null
  minTemperature: number | null
  maxTemperature: number | null
  minHumidity: number | null
  maxHumidity: number | null
  specialHandlingNotes: string | null
  appliedRulesOrigins: {
    temperatureOrigin: StorageConstraintScope | null
    humidityOrigin: StorageConstraintScope | null
    weightOrigin: StorageConstraintScope | null
    stackOrigin: StorageConstraintScope | null
  }
}

