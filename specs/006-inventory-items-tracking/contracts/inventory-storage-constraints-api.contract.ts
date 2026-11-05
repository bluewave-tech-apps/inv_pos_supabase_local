/**
 * Inventory Storage Constraints & Hierarchy Resolution API Contract
 * Feature: 006-inventory-items-tracking
 */

import { z } from 'zod'

export const StorageConstraintScopeSchema = z.enum(['ITEM_DEFAULT', 'WAREHOUSE_OVERRIDE', 'LOCATION_OVERRIDE'])
export type StorageConstraintScope = z.infer<typeof StorageConstraintScopeSchema>

export const SaveStorageConstraintSchema = z
  .object({
    inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
    warehouseId: z.string().nullable().optional(),
    locationId: z.string().nullable().optional(),
    minStorageQty: z.number().min(0).optional(),
    maxStorageQty: z.number().min(0).optional(),
    maxWeight: z.number().min(0).optional(),
    maxStackHeight: z.number().int().min(1).optional(),
    minTemperature: z.number().optional(),
    maxTemperature: z.number().optional(),
    minHumidity: z.number().min(0).max(100).optional(),
    maxHumidity: z.number().min(0).max(100).optional(),
    specialHandlingNotes: z.string().max(2000).optional(),
  })
  .refine(
    (data) => {
      if (data.locationId && !data.warehouseId) {
        return false
      }
      return true
    },
    {
      message: 'Location override requires a parent warehouse ID',
      path: ['locationId'],
    }
  )
  .refine(
    (data) => {
      if (data.minTemperature !== undefined && data.maxTemperature !== undefined) {
        return data.minTemperature <= data.maxTemperature
      }
      return true
    },
    {
      message: 'Minimum temperature cannot exceed maximum temperature',
      path: ['minTemperature'],
    }
  )
  .refine(
    (data) => {
      if (data.minHumidity !== undefined && data.maxHumidity !== undefined) {
        return data.minHumidity <= data.maxHumidity
      }
      return true
    },
    {
      message: 'Minimum humidity cannot exceed maximum humidity',
      path: ['minHumidity'],
    }
  )
  .refine(
    (data) => {
      if (data.minStorageQty !== undefined && data.maxStorageQty !== undefined) {
        return data.minStorageQty <= data.maxStorageQty
      }
      return true
    },
    {
      message: 'Minimum storage quantity cannot exceed maximum storage quantity',
      path: ['minStorageQty'],
    }
  )
export type SaveStorageConstraintInput = z.infer<typeof SaveStorageConstraintSchema>

export const ResolveStorageConstraintsInputSchema = z.object({
  inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
  warehouseId: z.string().min(1, 'Warehouse ID is required'),
  locationId: z.string().nullable().optional(),
})
export type ResolveStorageConstraintsInput = z.infer<typeof ResolveStorageConstraintsInputSchema>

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

