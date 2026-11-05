/**
 * TanStack Query Hooks for Batch/Lot Tracking & Tracking Policies
 * Feature: 006-inventory-items-tracking (US5 / T046)
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  updateTrackingPolicyServerFn,
  getBatchesServerFn,
  createBatchServerFn,
  updateBatchStatusServerFn,
  getAvailableBatchesForIssueServerFn,
} from '../api/inventory-tracking.server'
import type {
  UpdateTrackingPolicyInput,
  CreateBatchInput,
  UpdateBatchStatusInput,
  ListBatchesQueryInput,
} from '../schemas/inventory-tracking.schema'

export const inventoryBatchKeys = {
  all: ['inventory-batches'] as const,
  list: (filters?: ListBatchesQueryInput) =>
    [...inventoryBatchKeys.all, 'list', filters ?? {}] as const,
  availableForIssue: (inventoryItemId: string) =>
    [...inventoryBatchKeys.all, 'issuable', inventoryItemId] as const,
}

export function useBatchesQuery(filters?: ListBatchesQueryInput) {
  return useQuery({
    queryKey: inventoryBatchKeys.list(filters),
    queryFn: () => getBatchesServerFn({ data: filters ?? {} }),
  })
}

export function useAvailableBatchesForIssueQuery(inventoryItemId: string) {
  return useQuery({
    queryKey: inventoryBatchKeys.availableForIssue(inventoryItemId),
    queryFn: () => getAvailableBatchesForIssueServerFn({ data: { inventoryItemId } }),
    enabled: Boolean(inventoryItemId),
  })
}

export function useUpdateTrackingPolicyMutation(inventoryItemId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateTrackingPolicyInput) =>
      updateTrackingPolicyServerFn({ data: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory-items', 'detail', inventoryItemId] })
      queryClient.invalidateQueries({ queryKey: inventoryBatchKeys.all })
    },
  })
}

export function useCreateBatchMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateBatchInput) => createBatchServerFn({ data: input }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: inventoryBatchKeys.all })
      queryClient.invalidateQueries({
        queryKey: ['inventory-items', 'detail', variables.inventoryItemId],
      })
    },
  })
}

export function useUpdateBatchStatusMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateBatchStatusInput) => updateBatchStatusServerFn({ data: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventoryBatchKeys.all })
    },
  })
}

