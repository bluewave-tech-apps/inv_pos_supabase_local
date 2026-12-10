import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { listCurrenciesServerFn } from '@/modules/finance/api/currency.server'
import { listCountriesServerFn } from '@/modules/geography/api/geography.server'
import { getCurrentCompanyProfileServerFn, upsertCompanyServerFn } from '../api/organization.server'
import type { UpsertCompanyInput } from '../schemas/organization.schema'
import type {
  CompanyCountryDTO,
  CompanyCurrencyDTO,
  CompanyProfileDTO,
} from '../types/organization.types'

export const COMPANY_PROFILE_QUERY_KEY = ['organization', 'company-profile'] as const

/**
 * Fetches the authoritative company profile for the authenticated tenant context.
 */
export function useCompanyProfile() {
  return useQuery<CompanyProfileDTO | null>({
    queryKey: COMPANY_PROFILE_QUERY_KEY,
    queryFn: async () => {
      return getCurrentCompanyProfileServerFn()
    },
  })
}

/**
 * Fetches active countries and currencies required by the company profile form.
 */
export function useCompanyLookups() {
  const countriesQuery = useQuery<CompanyCountryDTO[]>({
    queryKey: ['organization', 'company-lookups', 'countries'],
    queryFn: async () => {
      const res = await listCountriesServerFn({ data: true })
      return res as CompanyCountryDTO[]
    },
    staleTime: 1000 * 60 * 10,
  })

  const currenciesQuery = useQuery<CompanyCurrencyDTO[]>({
    queryKey: ['organization', 'company-lookups', 'currencies'],
    queryFn: async () => {
      const res = await listCurrenciesServerFn({ data: true })
      return res as CompanyCurrencyDTO[]
    },
    staleTime: 1000 * 60 * 10,
  })

  return {
    countries: countriesQuery.data ?? [],
    currencies: currenciesQuery.data ?? [],
    isLoading: countriesQuery.isLoading || currenciesQuery.isLoading,
    isError: countriesQuery.isError || currenciesQuery.isError,
    error: countriesQuery.error ?? currenciesQuery.error,
    refetch: async () => {
      await Promise.all([countriesQuery.refetch(), currenciesQuery.refetch()])
    },
  }
}

/**
 * Saves (creates or updates) the company profile and invalidates related company caches.
 */
export function useSaveCompanyProfile() {
  const queryClient = useQueryClient()

  return useMutation<CompanyProfileDTO, Error, UpsertCompanyInput>({
    mutationFn: async (input) => {
      return upsertCompanyServerFn({ data: input })
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: COMPANY_PROFILE_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: ['active-company-context'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'companies'] }),
      ])
    },
  })
}
