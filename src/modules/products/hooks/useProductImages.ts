import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  listProductImagesServerFn,
  uploadProductImageServerFn,
  deleteProductImageServerFn,
  setPrimaryProductImageServerFn,
  reorderProductImagesServerFn,
} from '../api/product-images.server'
import { productKeys } from './useProducts'
import type {
  UploadProductImageInput,
  DeleteProductImageInput,
  SetPrimaryProductImageInput,
  ReorderProductImagesInput,
} from '../schemas/product-image.schema'

export const productImageKeys = {
  all: ['product-images'] as const,
  byProduct: (productId: string) =>
    [...productImageKeys.all, productId] as const,
}

/**
 * Safely encodes a browser File into a base64 string without using
 * spread syntax on large Uint8Arrays (prevents stack overflow).
 */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      if (typeof result !== 'string') {
        reject(new Error('Failed to read image file.'))
        return
      }
      const commaIdx = result.indexOf(',')
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result)
    }
    reader.onerror = () => {
      reject(reader.error || new Error('Failed to read image file.'))
    }
    reader.readAsDataURL(file)
  })
}

export function useProductImages(productId: string | undefined) {
  return useQuery({
    queryKey: productImageKeys.byProduct(productId || ''),
    queryFn: () =>
      listProductImagesServerFn({ data: { productId: productId! } }),
    enabled: Boolean(productId),
  })
}

export function useUploadProductImage(productId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UploadProductImageInput) =>
      uploadProductImageServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: productImageKeys.byProduct(productId),
      })
      queryClient.invalidateQueries({
        queryKey: productKeys.detail(productId),
      })
      queryClient.invalidateQueries({ queryKey: productKeys.lists() })
    },
  })
}

export function useDeleteProductImage(productId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: DeleteProductImageInput) =>
      deleteProductImageServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: productImageKeys.byProduct(productId),
      })
      queryClient.invalidateQueries({
        queryKey: productKeys.detail(productId),
      })
      queryClient.invalidateQueries({ queryKey: productKeys.lists() })
    },
  })
}

export function useSetPrimaryProductImage(productId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: SetPrimaryProductImageInput) =>
      setPrimaryProductImageServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: productImageKeys.byProduct(productId),
      })
      queryClient.invalidateQueries({
        queryKey: productKeys.detail(productId),
      })
      queryClient.invalidateQueries({ queryKey: productKeys.lists() })
    },
  })
}

export function useReorderProductImages(productId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: ReorderProductImagesInput) =>
      reorderProductImagesServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: productImageKeys.byProduct(productId),
      })
      queryClient.invalidateQueries({
        queryKey: productKeys.detail(productId),
      })
      queryClient.invalidateQueries({ queryKey: productKeys.lists() })
    },
  })
}
