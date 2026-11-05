import { useQuery } from '@tanstack/react-query'
import { listUnitsServerFn } from '../api/units.server'

export const unitKeys = {
  all: ['units-of-measure'] as const,
  list: (categoryId?: number) => [...unitKeys.all, 'list', { categoryId }] as const,
}

export function useUnitsOfMeasure(categoryId?: number) {
  return useQuery({
    queryKey: unitKeys.list(categoryId),
    queryFn: () => listUnitsServerFn({ data: categoryId }),
  })
}

