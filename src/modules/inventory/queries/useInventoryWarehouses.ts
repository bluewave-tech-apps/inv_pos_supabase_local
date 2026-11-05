/**
 * TanStack Query Hooks for Inventory Warehouse Assignments
 * Feature: 006-inventory-items-tracking
 */

import { queryOptions, useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getWarehouseSettingsServerFn,
  assignWarehouseServerFn,
  updateWarehouseCapabilitiesServerFn,
  setDefaultWarehouseServerFn,
  removeWarehouseAssignmentServerFn,
} from '../api/inventory-warehouse.server'
import { inventoryItemsKeys } from './useInventoryItems'
import type {
  AssignWarehouseItemInput,
  UpdateWarehouseCapabilitiesInput,
  SetDefaultWarehouseInput,
  RemoveWarehouseAssignmentInput,
} from '../schemas/inventory-warehouse.schema'

export const inventoryWarehouseKeys = {
  all: ['inventory-warehouses'] as const,
  byItem: (inventoryItemId: string) =>
    [...inventoryWarehouseKeys.all, inventoryItemId] as const,
}

export const warehouseSettingsQueryOptions = (inventoryItemId: string) =>
  queryOptions({
    queryKey: inventoryWarehouseKeys.byItem(inventoryItemId),
    queryFn: () => getWarehouseSettingsServerFn({ data: { inventoryItemId } }),
    enabled: Boolean(inventoryItemId),
  })

export function useInventoryWarehouseSettingsQuery(inventoryItemId: string) {
  return useQuery(warehouseSettingsQueryOptions(inventoryItemId))
}

export const useWarehouseSettingsQuery = useInventoryWarehouseSettingsQuery

export function useAssignWarehouseMutation(inventoryItemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: AssignWarehouseItemInput) => assignWarehouseServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: inventoryWarehouseKeys.byItem(inventoryItemId),
      })
      queryClient.invalidateQueries({
        queryKey: inventoryItemsKeys.detail(inventoryItemId),
      })
      queryClient.invalidateQueries({
        queryKey: inventoryItemsKeys.lists(),
      })
    },
  })
}

export function useUpdateWarehouseCapabilitiesMutation(inventoryItemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateWarehouseCapabilitiesInput) =>
      updateWarehouseCapabilitiesServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: inventoryWarehouseKeys.byItem(inventoryItemId),
      })
      queryClient.invalidateQueries({
        queryKey: inventoryItemsKeys.detail(inventoryItemId),
      })
    },
  })
}

export function useSetDefaultWarehouseMutation(inventoryItemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: SetDefaultWarehouseInput) => setDefaultWarehouseServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: inventoryWarehouseKeys.byItem(inventoryItemId),
      })
      queryClient.invalidateQueries({
        queryKey: inventoryItemsKeys.detail(inventoryItemId),
      })
      queryClient.invalidateQueries({
        queryKey: inventoryItemsKeys.lists(),
      })
    },
  })
}

export function useRemoveWarehouseAssignmentMutation(inventoryItemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: RemoveWarehouseAssignmentInput) =>
      removeWarehouseAssignmentServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: inventoryWarehouseKeys.byItem(inventoryItemId),
      })
      queryClient.invalidateQueries({
        queryKey: inventoryItemsKeys.detail(inventoryItemId),
      })
      queryClient.invalidateQueries({
        queryKey: inventoryItemsKeys.lists(),
      })
    },
  })
}

