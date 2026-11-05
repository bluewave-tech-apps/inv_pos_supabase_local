/**
 * TanStack Query Hooks for Inventory Storage Constraints
 * Feature: 006-inventory-items-tracking (US4 / T039)
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getStorageConstraintsServerFn,
  resolveEffectiveStorageConstraintsServerFn,
  upsertStorageConstraintServerFn,
  deleteStorageConstraintServerFn,
  getWarehouseLocationsForStorageServerFn,
} from '../api/inventory-storage.server'
import type {
  SaveStorageConstraintInput,
  DeleteStorageConstraintInput,
} from '../schemas/inventory-storage.schema'

export const inventoryStorageKeys = {
  all: ['inventory-storage'] as const,
  list: (itemId: string) => [...inventoryStorageKeys.all, 'list', itemId] as const,
  resolved: (itemId: string, warehouseId: string, locationId?: string | null) =>
    [...inventoryStorageKeys.all, 'resolved', itemId, warehouseId, locationId ?? 'none'] as const,
  locations: (warehouseId: string) =>
    [...inventoryStorageKeys.all, 'locations', warehouseId] as const,
}

export function useStorageConstraintsQuery(inventoryItemId: string) {
  return useQuery({
    queryKey: inventoryStorageKeys.list(inventoryItemId),
    queryFn: () => getStorageConstraintsServerFn({ data: { inventoryItemId } }),
    enabled: Boolean(inventoryItemId),
  })
}

export function useResolvedStorageConstraintsQuery(
  inventoryItemId: string,
  warehouseId: string,
  locationId?: string | null
) {
  return useQuery({
    queryKey: inventoryStorageKeys.resolved(inventoryItemId, warehouseId, locationId),
    queryFn: () =>
      resolveEffectiveStorageConstraintsServerFn({
        data: { inventoryItemId, warehouseId, locationId: locationId ?? null },
      }),
    enabled: Boolean(inventoryItemId && warehouseId),
  })
}

export function useWarehouseLocationsForStorageQuery(warehouseId: string | null | undefined) {
  return useQuery({
    queryKey: inventoryStorageKeys.locations(warehouseId ?? ''),
    queryFn: () =>
      getWarehouseLocationsForStorageServerFn({ data: { warehouseId: warehouseId! } }),
    enabled: Boolean(warehouseId),
  })
}

export function useUpsertStorageConstraintMutation(inventoryItemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SaveStorageConstraintInput) =>
      upsertStorageConstraintServerFn({ data: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryStorageKeys.all })
      queryClient.invalidateQueries({ queryKey: ['inventory-items', 'detail', inventoryItemId] })
    },
  })
}

export function useDeleteStorageConstraintMutation(inventoryItemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: DeleteStorageConstraintInput) =>
      deleteStorageConstraintServerFn({ data: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryStorageKeys.all })
      queryClient.invalidateQueries({ queryKey: ['inventory-items', 'detail', inventoryItemId] })
    },
  })
}

