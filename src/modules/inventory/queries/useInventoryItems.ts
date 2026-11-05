/**
 * TanStack Query Hooks for Inventory Items Master
 * Feature: 006-inventory-items-tracking
 */

import { queryOptions, useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getInventoryItemsServerFn,
  getInventoryItemByIdServerFn,
  createInventoryItemServerFn,
  updateInventoryItemServerFn,
  archiveInventoryItemServerFn,
  getInventoryOnboardingLookupsServerFn,
} from '../api/inventory-items.server'
import type {
  InventoryItemFilterInput,
  CreateInventoryItemInput,
  UpdateInventoryItemInput,
  ArchiveInventoryItemInput,
} from '../schemas/inventory-item.schema'

export const inventoryItemsKeys = {
  all: ['inventory-items'] as const,
  lists: () => [...inventoryItemsKeys.all, 'list'] as const,
  list: (filter?: Partial<InventoryItemFilterInput>) =>
    [...inventoryItemsKeys.lists(), filter ?? {}] as const,
  details: () => [...inventoryItemsKeys.all, 'detail'] as const,
  detail: (id: string) => [...inventoryItemsKeys.details(), id] as const,
  lookups: () => [...inventoryItemsKeys.all, 'lookups'] as const,
}

export const inventoryItemsQueryOptions = (filter?: Partial<InventoryItemFilterInput>) =>
  queryOptions({
    queryKey: inventoryItemsKeys.list(filter),
    queryFn: () => getInventoryItemsServerFn({ data: filter }),
    staleTime: 1000 * 30,
  })

export const inventoryItemDetailQueryOptions = (id: string) =>
  queryOptions({
    queryKey: inventoryItemsKeys.detail(id),
    queryFn: () => getInventoryItemByIdServerFn({ data: { id } }),
    enabled: Boolean(id),
  })

export const inventoryOnboardingLookupsQueryOptions = () =>
  queryOptions({
    queryKey: inventoryItemsKeys.lookups(),
    queryFn: () => getInventoryOnboardingLookupsServerFn(),
    staleTime: 1000 * 60,
  })

export function useInventoryItemsQuery(filter?: Partial<InventoryItemFilterInput>) {
  return useQuery(inventoryItemsQueryOptions(filter))
}

export function useInventoryItemDetailQuery(id: string) {
  return useQuery(inventoryItemDetailQueryOptions(id))
}

export const useInventoryItemQuery = useInventoryItemDetailQuery

export function useInventoryOnboardingLookupsQuery() {
  return useQuery(inventoryOnboardingLookupsQueryOptions())
}

export function useCreateInventoryItemMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateInventoryItemInput) => createInventoryItemServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryItemsKeys.all })
    },
  })
}

export function useUpdateInventoryItemMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateInventoryItemInput) => updateInventoryItemServerFn({ data }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: inventoryItemsKeys.lists() })
      queryClient.invalidateQueries({ queryKey: inventoryItemsKeys.detail(updated.id) })
    },
  })
}

export function useArchiveInventoryItemMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: ArchiveInventoryItemInput) => archiveInventoryItemServerFn({ data }),
    onSuccess: (archived) => {
      queryClient.invalidateQueries({ queryKey: inventoryItemsKeys.lists() })
      queryClient.invalidateQueries({ queryKey: inventoryItemsKeys.detail(archived.id) })
    },
  })
}

