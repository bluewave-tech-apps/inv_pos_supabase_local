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
  tree: (includeInactive = false) => [...categoryKeys.all, 'tree', { includeInactive }] as const,
}

export function useCategoryTree(includeInactive = false) {
  return useQuery({
    queryKey: categoryKeys.tree(includeInactive),
    queryFn: () => getCategoryTreeServerFn({ data: includeInactive }),
  })
}

export function useCreateCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateCategoryInput) => createCategoryServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoryKeys.all })
    },
  })
}

export function useUpdateCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateCategoryInput) => updateCategoryServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoryKeys.all })
    },
  })
}

export function useDeleteCategory() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteCategoryServerFn({ data: id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoryKeys.all })
    },
  })
}

