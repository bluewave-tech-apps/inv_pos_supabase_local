import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  createAttributeServerFn,
  updateAttributeServerFn,
  deleteAttributeServerFn,
  listAttributesServerFn,
  getProductConfiguredAttributesServerFn,
  configureProductAttributesServerFn,
  generateMatrixPreviewServerFn,
  bulkCreateVariantsServerFn,
  getProductVariantsServerFn,
  toggleVariantStatusServerFn,
} from '../api/variants.server'
import type {
  CreateAttributeInput,
  UpdateAttributeInput,
  DeleteAttributeInput,
  GenerateMatrixInput,
  BulkCreateVariantsInput,
  ToggleVariantStatusInput,
  ConfigureProductAttributes,
} from '../schemas/variant.schema'
import { productKeys } from './useProducts'

export const variantKeys = {
  all: ['product-variants'] as const,
  attributes: () => [...variantKeys.all, 'attributes'] as const,
  configuredAttributes: (productId: string) =>
    [...variantKeys.all, 'configured-attributes', productId] as const,
  lists: () => [...variantKeys.all, 'list'] as const,
  list: (productId: string) => [...variantKeys.lists(), productId] as const,
}

export function useAttributes() {
  return useQuery({
    queryKey: variantKeys.attributes(),
    queryFn: () => listAttributesServerFn(),
  })
}

export function useCreateAttribute() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateAttributeInput) => createAttributeServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: variantKeys.attributes() })
    },
  })
}

export function useUpdateAttribute() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: UpdateAttributeInput) => updateAttributeServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: variantKeys.attributes() })
      queryClient.invalidateQueries({ queryKey: variantKeys.all })
    },
  })
}

export function useDeleteAttribute() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: DeleteAttributeInput) => deleteAttributeServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: variantKeys.attributes() })
      queryClient.invalidateQueries({ queryKey: variantKeys.all })
    },
  })
}

export function useProductConfiguredAttributes(productId: string | undefined) {
  return useQuery({
    queryKey: variantKeys.configuredAttributes(productId || ''),
    queryFn: () => getProductConfiguredAttributesServerFn({ data: productId! }),
    enabled: Boolean(productId),
  })
}

export function useConfigureProductAttributes() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: ConfigureProductAttributes) =>
      configureProductAttributesServerFn({ data }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: variantKeys.configuredAttributes(variables.productId),
      })
      queryClient.invalidateQueries({ queryKey: productKeys.detail(variables.productId) })
    },
  })
}

export function useProductVariants(productId: string | undefined) {
  return useQuery({
    queryKey: variantKeys.list(productId || ''),
    queryFn: () => getProductVariantsServerFn({ data: productId! }),
    enabled: Boolean(productId),
  })
}

export function useGenerateMatrixPreview() {
  return useMutation({
    mutationFn: (data: GenerateMatrixInput) => generateMatrixPreviewServerFn({ data }),
  })
}

export function useBulkCreateVariants() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: BulkCreateVariantsInput) => bulkCreateVariantsServerFn({ data }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: variantKeys.list(variables.productId) })
      queryClient.invalidateQueries({ queryKey: productKeys.detail(variables.productId) })
      queryClient.invalidateQueries({ queryKey: productKeys.lists() })
    },
  })
}

export function useToggleVariantStatus() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: ToggleVariantStatusInput) => toggleVariantStatusServerFn({ data }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: variantKeys.list(updated.productId) })
      queryClient.invalidateQueries({ queryKey: productKeys.detail(updated.productId) })
    },
  })
}

