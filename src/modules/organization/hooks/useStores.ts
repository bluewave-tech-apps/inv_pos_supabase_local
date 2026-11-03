/**
 * React Query Hooks for Store Management
 * Feature: 005-store-warehouse-assignment
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getStoresServerFn,
  getStoreByIdServerFn,
  createStoreServerFn,
  updateStoreServerFn,
  updateStoreStatusServerFn,
  getStoreAuditHistoryServerFn,
} from '../api/stores.server'
import type {
  StoreFilterInput,
  CreateStoreInput,
  UpdateStoreInput,
  StoreStatusInput,
} from '../types/store.types'

export const STORE_QUERY_KEYS = {
  all: ['stores'] as const,
  lists: () => [...STORE_QUERY_KEYS.all, 'list'] as const,
  list: (filter: StoreFilterInput) => [...STORE_QUERY_KEYS.lists(), filter] as const,
  details: () => [...STORE_QUERY_KEYS.all, 'detail'] as const,
  detail: (id: string) => [...STORE_QUERY_KEYS.details(), id] as const,
  audit: (id: string) => [...STORE_QUERY_KEYS.all, 'audit', id] as const,
}

/**
 * Fetch paginated stores with filters
 */
export function useStores(filter: StoreFilterInput = {}) {
  return useQuery({
    queryKey: STORE_QUERY_KEYS.list(filter),
    queryFn: () => getStoresServerFn({ data: filter }),
  })
}

/**
 * Fetch single store details by ID
 */
export function useStore(id: string) {
  return useQuery({
    queryKey: STORE_QUERY_KEYS.detail(id),
    queryFn: () => getStoreByIdServerFn({ data: id }),
    enabled: Boolean(id),
  })
}

/**
 * Fetch store security audit trail
 */
export function useStoreAuditHistory(id: string) {
  return useQuery({
    queryKey: STORE_QUERY_KEYS.audit(id),
    queryFn: () => getStoreAuditHistoryServerFn({ data: id }),
    enabled: Boolean(id),
  })
}

/**
 * Create a new store mutation
 */
export function useCreateStore() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: CreateStoreInput) => createStoreServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STORE_QUERY_KEYS.lists() })
    },
  })
}

/**
 * Update store configuration mutation
 */
export function useUpdateStore() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateStoreInput }) =>
      updateStoreServerFn({ data: { id, data } }),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: STORE_QUERY_KEYS.detail(id) })
      queryClient.invalidateQueries({ queryKey: STORE_QUERY_KEYS.lists() })
    },
  })
}

/**
 * Update store status mutation
 */
export function useUpdateStoreStatus() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: StoreStatusInput }) =>
      updateStoreStatusServerFn({ data: { id, status } }),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: STORE_QUERY_KEYS.detail(id) })
      queryClient.invalidateQueries({ queryKey: STORE_QUERY_KEYS.lists() })
    },
  })
}

