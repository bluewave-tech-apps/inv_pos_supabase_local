import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getInventoryListServerFn,
  createProductServerFn,
  adjustStockServerFn,
} from '../api/inventory.server'
import { CreateProductInput, AdjustStockInput } from '../schemas/inventory.schema'

export const INVENTORY_KEYS = {
  all: ['inventory'] as const,
  list: () => [...INVENTORY_KEYS.all, 'list'] as const,
  item: (id: string) => [...INVENTORY_KEYS.all, 'item', id] as const,
}

export function useInventoryQuery() {
  return useQuery({
    queryKey: INVENTORY_KEYS.list(),
    queryFn: async () => getInventoryListServerFn(),
    staleTime: 1000 * 30,
  })
}

export function useCreateProductMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (payload: CreateProductInput) => {
      return createProductServerFn({ data: payload })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: INVENTORY_KEYS.list() })
    },
  })
}

export function useAdjustStockMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (payload: AdjustStockInput) => {
      return adjustStockServerFn({ data: payload })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: INVENTORY_KEYS.list() })
    },
  })
}
