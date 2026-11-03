import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  addUnitConversionServerFn,
  getUnitConversionsServerFn,
  calculateBaseQuantityServerFn,
  removeUnitConversionServerFn,
  listUomsServerFn,
} from '../api/unit-conversions.server'
import type { AddUnitConversion, CalculateBaseQuantity, RemoveUnitConversion } from '../schemas/unit-conversion.schema'

export const unitConversionKeys = {
  all: ['unit-conversions'] as const,
  uoms: () => [...unitConversionKeys.all, 'uoms'] as const,
  conversions: (productId: string, variantId?: string | null) =>
    [...unitConversionKeys.all, productId, variantId || 'master'] as const,
}

export function useUoms() {
  return useQuery({
    queryKey: unitConversionKeys.uoms(),
    queryFn: () => listUomsServerFn(),
  })
}

export function useUnitConversions(productId: string | undefined, variantId?: string | null) {
  return useQuery({
    queryKey: unitConversionKeys.conversions(productId || '', variantId),
    queryFn: () => getUnitConversionsServerFn({ data: { productId: productId!, variantId } }),
    enabled: Boolean(productId),
  })
}

export function useAddUnitConversion() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: AddUnitConversion) => addUnitConversionServerFn({ data }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: unitConversionKeys.conversions(variables.productId, variables.variantId),
      })
    },
  })
}

export function useRemoveUnitConversion() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: RemoveUnitConversion) => removeUnitConversionServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: unitConversionKeys.all })
    },
  })
}

export function useCalculateBaseQuantity() {
  return useMutation({
    mutationFn: (data: CalculateBaseQuantity) => calculateBaseQuantityServerFn({ data }),
  })
}

