import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getCategoryTreeServerFn,
  createCategoryServerFn,
  updateCategoryServerFn,
  deleteCategoryServerFn,
} from '../api/categories.server'
import type { CreateCategoryInput, UpdateCategoryInput } from '../schemas/category.schema'

export const categoryKeys = {
  all: ['product-categories'] as const,
  tree: (includeInactive = false, companyId?: string) =>
    [...categoryKeys.all, 'tree', { includeInactive, companyId }] as const,
}

export function useCategoryTree(includeInactive = false, companyId?: string) {
  return useQuery({
    queryKey: categoryKeys.tree(includeInactive, companyId),
    queryFn: () => getCategoryTreeServerFn({ data: { includeInactive, companyId } }),
  })
}

export function useCreateCategory(companyId?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateCategoryInput & { companyId?: string }) =>
      createCategoryServerFn({ data: { ...data, companyId: data.companyId || companyId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoryKeys.all })
    },
  })
}

export function useUpdateCategory(companyId?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateCategoryInput & { companyId?: string }) =>
      updateCategoryServerFn({ data: { ...data, companyId: data.companyId || companyId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoryKeys.all })
    },
  })
}

export function useDeleteCategory(companyId?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteCategoryServerFn({ data: { id, companyId } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoryKeys.all })
    },
  })
}
