import { useQuery } from '@tanstack/react-query'
import { listTaxesServerFn } from '../api/tax.server'

export const taxKeys = {
  all: ['taxes'] as const,
  list: (jurisdictionId?: string) => [...taxKeys.all, 'list', { jurisdictionId }] as const,
}

export function useTaxes(jurisdictionId?: string) {
  return useQuery({
    queryKey: taxKeys.list(jurisdictionId),
    queryFn: () => listTaxesServerFn({ data: jurisdictionId }),
  })
}

