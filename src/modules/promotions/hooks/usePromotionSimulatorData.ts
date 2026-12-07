import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  getSimulatorBootstrapServerFn,
  listSimulatorProductVariantsServerFn,
  searchSimulatorProductsServerFn,
} from '../api/simulator.api'
import type {
  SimulatorBootstrapData,
  SimulatorProductOption,
  SimulatorProductVariantOption,
} from '../services/promotion-simulator-lookup.service'

export interface SimulatorProductFilters {
  search: string
  categoryId: string
  brandId: string
  status: string
}

export function useSimulatorBootstrap() {
  return useQuery<SimulatorBootstrapData>({
    queryKey: ['promotions', 'simulator', 'bootstrap'],
    queryFn: () => getSimulatorBootstrapServerFn() as Promise<SimulatorBootstrapData>,
    staleTime: 60_000,
  })
}

export function useSimulatorProducts(filters: SimulatorProductFilters, enabled = true) {
  return useQuery<SimulatorProductOption[]>({
    queryKey: ['promotions', 'simulator', 'products', filters],
    queryFn: () =>
      searchSimulatorProductsServerFn({
        data: {
          search: filters.search || undefined,
          categoryId: filters.categoryId || undefined,
          brandId: filters.brandId || undefined,
          status: filters.status || undefined,
          limit: 150,
        },
      }) as Promise<SimulatorProductOption[]>,
    enabled,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  })
}

export function useSimulatorProductVariants(productId: string | null, onlyActive: boolean) {
  return useQuery<SimulatorProductVariantOption[]>({
    queryKey: ['promotions', 'simulator', 'variants', productId, onlyActive],
    queryFn: () => {
      if (!productId) return Promise.resolve([])
      return listSimulatorProductVariantsServerFn({
        data: {
          productId,
          onlyActive,
        },
      }) as Promise<SimulatorProductVariantOption[]>
    },
    enabled: Boolean(productId),
    staleTime: 30_000,
  })
}
