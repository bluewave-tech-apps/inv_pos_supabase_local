import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  listBrandsServerFn,
  createBrandServerFn,
  updateBrandServerFn,
  deleteBrandServerFn,
} from '../api/brands.server'
import type { CreateBrandInput, UpdateBrandInput } from '../schemas/brand.schema'

export const brandKeys = {
  all: ['brands'] as const,
  list: (includeInactive = false) => [...brandKeys.all, 'list', { includeInactive }] as const,
}

export function useBrands(includeInactive = false) {
  return useQuery({
    queryKey: brandKeys.list(includeInactive),
    queryFn: () => listBrandsServerFn({ data: includeInactive }),
  })
}

export function useCreateBrand() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateBrandInput) => createBrandServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: brandKeys.all })
    },
  })
}

export function useUpdateBrand() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateBrandInput) => updateBrandServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: brandKeys.all })
    },
  })
}

export function useDeleteBrand() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteBrandServerFn({ data: id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: brandKeys.all })
    },
  })
}

