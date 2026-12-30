/**
 * React Query Hooks for Store-Warehouse Assignments
 * Feature: 005-store-warehouse-assignment
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  listAssignableWarehousesServerFn,
  getStoreWarehousesServerFn,
  assignWarehouseServerFn,
  updateAssignmentCapabilitiesServerFn,
  deactivateAssignmentServerFn,
  setDefaultSourcesServerFn,
  reviewAssignmentServerFn,
  getPendingApprovalsServerFn,
} from '../api/store-warehouses.server'
import { STORE_QUERY_KEYS } from './useStores'
import type {
  AssignWarehouseInput,
  UpdateAssignmentCapabilitiesInput,
  SetDefaultSourcesInput,
  ReviewAssignmentInput,
} from '../types/store-warehouse.types'

export const WAREHOUSE_ASSIGNMENT_QUERY_KEYS = {
  all: ['store-warehouses'] as const,
  assignableWarehouses: () =>
    [...WAREHOUSE_ASSIGNMENT_QUERY_KEYS.all, 'assignable-warehouses'] as const,
  byStore: (storeId: string) => [...WAREHOUSE_ASSIGNMENT_QUERY_KEYS.all, 'store', storeId] as const,
  pendingApprovals: () => [...WAREHOUSE_ASSIGNMENT_QUERY_KEYS.all, 'pending-approvals'] as const,
}

/**
 * Fetch active non-deleted warehouses available for store assignment
 */
export function useAssignableWarehouses(enabled = true) {
  return useQuery({
    queryKey: WAREHOUSE_ASSIGNMENT_QUERY_KEYS.assignableWarehouses(),
    queryFn: () => listAssignableWarehousesServerFn(),
    enabled,
  })
}

/**
 * Fetch all warehouse assignments for a store
 */
export function useStoreWarehouses(storeId: string) {
  return useQuery({
    queryKey: WAREHOUSE_ASSIGNMENT_QUERY_KEYS.byStore(storeId),
    queryFn: () => getStoreWarehousesServerFn({ data: storeId }),
    enabled: Boolean(storeId),
  })
}

/**
 * Assign warehouse to store mutation
 */
export function useAssignWarehouse() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: AssignWarehouseInput) => assignWarehouseServerFn({ data }),
    onSuccess: (_, { storeId }) => {
      queryClient.invalidateQueries({
        queryKey: WAREHOUSE_ASSIGNMENT_QUERY_KEYS.byStore(storeId),
      })
      queryClient.invalidateQueries({ queryKey: STORE_QUERY_KEYS.detail(storeId) })
      queryClient.invalidateQueries({ queryKey: STORE_QUERY_KEYS.lists() })
    },
  })
}

/**
 * Update assignment capabilities & priority mutation
 */
export function useUpdateAssignmentCapabilities() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      id,
      storeId,
      data,
    }: {
      id: string
      storeId: string
      data: UpdateAssignmentCapabilitiesInput
    }) => updateAssignmentCapabilitiesServerFn({ data: { id, data } }),
    onSuccess: (_, { storeId }) => {
      queryClient.invalidateQueries({
        queryKey: WAREHOUSE_ASSIGNMENT_QUERY_KEYS.byStore(storeId),
      })
      queryClient.invalidateQueries({ queryKey: STORE_QUERY_KEYS.detail(storeId) })
    },
  })
}

/**
 * Deactivate warehouse assignment mutation
 */
export function useDeactivateAssignment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, storeId }: { id: string; storeId: string }) =>
      deactivateAssignmentServerFn({ data: id }),
    onSuccess: (_, { storeId }) => {
      queryClient.invalidateQueries({
        queryKey: WAREHOUSE_ASSIGNMENT_QUERY_KEYS.byStore(storeId),
      })
      queryClient.invalidateQueries({ queryKey: STORE_QUERY_KEYS.detail(storeId) })
      queryClient.invalidateQueries({ queryKey: STORE_QUERY_KEYS.lists() })
    },
  })
}

/**
 * Promote / set default operational sources mutation
 */
export function useSetDefaultSources() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: SetDefaultSourcesInput) => setDefaultSourcesServerFn({ data }),
    onSuccess: (_, { storeId }) => {
      queryClient.invalidateQueries({
        queryKey: WAREHOUSE_ASSIGNMENT_QUERY_KEYS.byStore(storeId),
      })
      queryClient.invalidateQueries({ queryKey: STORE_QUERY_KEYS.detail(storeId) })
      queryClient.invalidateQueries({ queryKey: STORE_QUERY_KEYS.lists() })
    },
  })
}

/**
 * Review assignment mutation (Approve / Reject)
 */
export function useReviewAssignment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: ReviewAssignmentInput) => reviewAssignmentServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: WAREHOUSE_ASSIGNMENT_QUERY_KEYS.all,
      })
      queryClient.invalidateQueries({ queryKey: STORE_QUERY_KEYS.all })
    },
  })
}

/**
 * Fetch pending assignments awaiting approval
 */
export function usePendingAssignmentApprovals() {
  return useQuery({
    queryKey: WAREHOUSE_ASSIGNMENT_QUERY_KEYS.pendingApprovals(),
    queryFn: () => getPendingApprovalsServerFn(),
  })
}

