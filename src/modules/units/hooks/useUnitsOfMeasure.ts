import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getUnitByIdServerFn,
  listUnitsServerFn,
  updateUnitOfMeasureServerFn,
} from '../api/units.server'

export const unitKeys = {
  all: ['units-of-measure'] as const,
  list: (categoryId?: number) => [...unitKeys.all, 'list', { categoryId }] as const,
  detail: (unitId: string | null) => [...unitKeys.all, 'detail', unitId] as const,
}

export function useUnitsOfMeasure(categoryId?: number) {
  return useQuery({
    queryKey: unitKeys.list(categoryId),
    queryFn: () => listUnitsServerFn({ data: categoryId }),
  })
}

export function useUnitDetail(unitId: string | null, enabled = true) {
  return useQuery({
    queryKey: unitKeys.detail(unitId),
    queryFn: () => getUnitByIdServerFn({ data: unitId! }),
    enabled: Boolean(unitId) && enabled,
  })
}

export function useUpdateUnitOfMeasure() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      unitId: string
      categoryId: number
      code: string
      name: string
      symbol?: string | null
      isBaseUnit: boolean
      factorToBase: string
      decimalPlaces: number
      isActive: boolean
    }) => updateUnitOfMeasureServerFn({ data: payload }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: unitKeys.all })
    },
  })
}

