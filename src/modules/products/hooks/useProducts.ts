import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  listProductsServerFn,
  getProductByIdServerFn,
  createProductServerFn,
  updateProductServerFn,
} from '../api/products.server'
import type { ProductFilter, CreateProductInput, UpdateProductInput } from '../schemas/product.schema'

export const productKeys = {
  all: ['products'] as const,
  lists: () => [...productKeys.all, 'list'] as const,
  list: (filter: ProductFilter) => [...productKeys.lists(), filter] as const,
  details: () => [...productKeys.all, 'detail'] as const,
  detail: (id: string) => [...productKeys.details(), id] as const,
}

export function useProducts(filter: ProductFilter) {
  return useQuery({
    queryKey: productKeys.list(filter),
    queryFn: () => listProductsServerFn({ data: filter }),
    placeholderData: (prev) => prev,
  })
}

export function useProduct(id: string | undefined) {
  return useQuery({
    queryKey: productKeys.detail(id || ''),
    queryFn: () => getProductByIdServerFn({ data: id! }),
    enabled: Boolean(id),
  })
}

export function useCreateProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateProductInput) => createProductServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: productKeys.lists() })
    },
  })
}

export function useUpdateProduct() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateProductInput) => updateProductServerFn({ data }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: productKeys.lists() })
      queryClient.invalidateQueries({ queryKey: productKeys.detail(updated.id) })
    },
  })
}

