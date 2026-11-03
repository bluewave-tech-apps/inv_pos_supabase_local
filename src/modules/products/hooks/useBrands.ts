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
  list: (includeInactive = false, companyId?: string) =>
    [...brandKeys.all, 'list', { includeInactive, companyId }] as const,
}

export function useBrands(includeInactive = false, companyId?: string) {
  return useQuery({
    queryKey: brandKeys.list(includeInactive, companyId),
    queryFn: () => listBrandsServerFn({ data: { includeInactive, companyId } }),
  })
}

export function useCreateBrand(companyId?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateBrandInput & { companyId?: string }) =>
      createBrandServerFn({ data: { ...data, companyId: data.companyId || companyId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: brandKeys.all })
    },
  })
}

export function useUpdateBrand(companyId?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateBrandInput & { companyId?: string }) =>
      updateBrandServerFn({ data: { ...data, companyId: data.companyId || companyId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: brandKeys.all })
    },
  })
}

export function useDeleteBrand(companyId?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteBrandServerFn({ data: { id, companyId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: brandKeys.all })
    },
  })
}
