import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  changeSkuServerFn,
  getSkuHistoryServerFn,
  addBarcodeServerFn,
  removeBarcodeServerFn,
  getProductBarcodesServerFn,
  resolveBarcodeServerFn,
} from '../api/sku-barcodes.server'
import type { ChangeSkuInput, AddBarcode, RemoveBarcode } from '../schemas/sku-barcode.schema'
import { productKeys } from './useProducts'
import { variantKeys } from './useProductVariants'

export const skuBarcodeKeys = {
  all: ['sku-barcodes'] as const,
  skuHistory: (productId: string, variantId?: string | null) =>
    [...skuBarcodeKeys.all, 'sku-history', productId, variantId || 'master'] as const,
  barcodes: (productId: string, variantId?: string | null) =>
    [...skuBarcodeKeys.all, 'barcodes', productId, variantId || 'master'] as const,
}

export function useSkuHistory(productId: string | undefined, variantId?: string | null) {
  return useQuery({
    queryKey: skuBarcodeKeys.skuHistory(productId || '', variantId),
    queryFn: () => getSkuHistoryServerFn({ data: { productId: productId!, variantId } }),
    enabled: Boolean(productId),
  })
}

export function useChangeSku() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: ChangeSkuInput) => changeSkuServerFn({ data }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: skuBarcodeKeys.skuHistory(variables.productId, variables.variantId),
      })
      queryClient.invalidateQueries({ queryKey: productKeys.detail(variables.productId) })
      queryClient.invalidateQueries({ queryKey: productKeys.lists() })
      if (variables.variantId) {
        queryClient.invalidateQueries({ queryKey: variantKeys.list(variables.productId) })
      }
    },
  })
}

export function useProductBarcodes(productId: string | undefined, variantId?: string | null) {
  return useQuery({
    queryKey: skuBarcodeKeys.barcodes(productId || '', variantId),
    queryFn: () => getProductBarcodesServerFn({ data: { productId: productId!, variantId } }),
    enabled: Boolean(productId),
  })
}

export function useAddBarcode() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: AddBarcode) => addBarcodeServerFn({ data }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: skuBarcodeKeys.barcodes(variables.productId, variables.variantId),
      })
    },
  })
}

export function useRemoveBarcode() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: RemoveBarcode) => removeBarcodeServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: skuBarcodeKeys.all })
    },
  })
}

export function useResolveBarcode() {
  return useMutation({
    mutationFn: (barcode: string) => resolveBarcodeServerFn({ data: { barcode } }),
  })
}

