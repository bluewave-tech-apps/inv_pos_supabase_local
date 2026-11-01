import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getTablesServerFn,
  getActiveOrdersServerFn,
  placeOrderServerFn,
  updateTableStatusServerFn,
} from '../api/restaurant.server'
import { CreateOrderInput, UpdateTableStatusInput } from '../schemas/restaurant.schema'

export const RESTAURANT_KEYS = {
  all: ['restaurant'] as const,
  tables: () => [...RESTAURANT_KEYS.all, 'tables'] as const,
  orders: () => [...RESTAURANT_KEYS.all, 'orders'] as const,
}

export function useTablesQuery() {
  return useQuery({
    queryKey: RESTAURANT_KEYS.tables(),
    queryFn: async () => getTablesServerFn(),
    refetchInterval: 15000,
  })
}

export function useOrdersQuery() {
  return useQuery({
    queryKey: RESTAURANT_KEYS.orders(),
    queryFn: async () => getActiveOrdersServerFn(),
    refetchInterval: 10000,
  })
}

export function usePlaceOrderMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (payload: CreateOrderInput) => {
      return placeOrderServerFn({ data: payload })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: RESTAURANT_KEYS.orders() })
    },
  })
}

export function useUpdateTableStatusMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (payload: UpdateTableStatusInput) => {
      return updateTableStatusServerFn({ data: payload })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: RESTAURANT_KEYS.tables() })
    },
  })
}
