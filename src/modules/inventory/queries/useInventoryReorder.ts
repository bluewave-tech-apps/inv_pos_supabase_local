/**
 * TanStack Query Hooks for Reorder Policies & Resolution
 * Feature: 006-inventory-items-tracking
 */

import { queryOptions, useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getReorderPoliciesServerFn,
  resolveEffectiveReorderPolicyServerFn,
  upsertReorderPolicyServerFn,
  deleteReorderPolicyServerFn,
  getReorderPolicyHistoryServerFn,
} from '../api/inventory-reorder.server'
import { inventoryItemsKeys } from './useInventoryItems'
import type {
  SaveReorderPolicyInput,
  DeleteReorderPolicyInput,
} from '../schemas/inventory-reorder.schema'

export const inventoryReorderKeys = {
  all: ['inventory-reorder'] as const,
  byItem: (inventoryItemId: string) =>
    [...inventoryReorderKeys.all, inventoryItemId] as const,
  resolved: (inventoryItemId: string, warehouseId: string) =>
    [...inventoryReorderKeys.byItem(inventoryItemId), 'resolved', warehouseId] as const,
  history: (inventoryItemId: string) =>
    [...inventoryReorderKeys.byItem(inventoryItemId), 'history'] as const,
}

export function useReorderPoliciesQuery(inventoryItemId: string) {
  return useQuery(
    queryOptions({
      queryKey: inventoryReorderKeys.byItem(inventoryItemId),
      queryFn: () => getReorderPoliciesServerFn({ data: { inventoryItemId } }),
      enabled: Boolean(inventoryItemId),
    })
  )
}

export function useResolveReorderPolicyQuery(
  inventoryItemId: string,
  warehouseId: string | null
) {
  return useQuery(
    queryOptions({
      queryKey: inventoryReorderKeys.resolved(inventoryItemId, warehouseId ?? ''),
      queryFn: () =>
        resolveEffectiveReorderPolicyServerFn({
          data: { inventoryItemId, warehouseId: warehouseId! },
        }),
      enabled: Boolean(inventoryItemId && warehouseId),
    })
  )
}

export function useReorderPolicyHistoryQuery(inventoryItemId: string) {
  return useQuery(
    queryOptions({
      queryKey: inventoryReorderKeys.history(inventoryItemId),
      queryFn: () => getReorderPolicyHistoryServerFn({ data: { inventoryItemId } }),
      enabled: Boolean(inventoryItemId),
    })
  )
}

export function useUpsertReorderPolicyMutation(inventoryItemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: SaveReorderPolicyInput) => upsertReorderPolicyServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: inventoryReorderKeys.byItem(inventoryItemId),
      })
      queryClient.invalidateQueries({
        queryKey: inventoryItemsKeys.detail(inventoryItemId),
      })
    },
  })
}

export function useDeleteReorderPolicyMutation(inventoryItemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: DeleteReorderPolicyInput) => deleteReorderPolicyServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: inventoryReorderKeys.byItem(inventoryItemId),
      })
      queryClient.invalidateQueries({
        queryKey: inventoryItemsKeys.detail(inventoryItemId),
      })
    },
  })
}

