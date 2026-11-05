/**
 * Inventory Storage Constraints & 3-Tier Hierarchy Resolution Schemas
 * Feature: 006-inventory-items-tracking (US4 / T036)
 */

import { z } from 'zod'

export const StorageConstraintScopeSchema = z.enum([
  'ITEM_DEFAULT',
  'WAREHOUSE_OVERRIDE',
  'LOCATION_OVERRIDE',
])
export type StorageConstraintScope = z.infer<typeof StorageConstraintScopeSchema>

export const SaveStorageConstraintSchema = z
  .object({
    inventoryItemId: z.string().min(1, 'Inventory item ID is required'),
    warehouseId: z.string().nullable().optional(),
    locationId: z.string().nullable().optional(),
    minStorageQty: z.number().min(0).nullable().optional(),
    maxStorageQty: z.number().min(0).nullable().optional(),
    maxWeight: z.number().min(0).nullable().optional(),
    maxStackHeight: z.number().int().min(1).nullable().optional(),
    minTemperature: z.number().nullable().optional(),
    maxTemperature: z.number().nullable().optional(),
    minHumidity: z.number().min(0).max(100).nullable().optional(),
    maxHumidity: z.number().min(0).max(100).nullable().optional(),
    specialHandlingNotes: z.string().max(2000).nullable().optional(),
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
      if (
        data.minTemperature !== undefined &&
        data.minTemperature !== null &&
        data.maxTemperature !== undefined &&
        data.maxTemperature !== null
      ) {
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
      if (
        data.minHumidity !== undefined &&
        data.minHumidity !== null &&
        data.maxHumidity !== undefined &&
        data.maxHumidity !== null
      ) {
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
      if (
        data.minStorageQty !== undefined &&
        data.minStorageQty !== null &&
        data.maxStorageQty !== undefined &&
        data.maxStorageQty !== null
      ) {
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

export const DeleteStorageConstraintInputSchema = z.object({
  constraintId: z.string().min(1, 'Constraint ID is required'),
  changeReason: z.string().max(500).optional(),
})
export type DeleteStorageConstraintInput = z.infer<typeof DeleteStorageConstraintInputSchema>

