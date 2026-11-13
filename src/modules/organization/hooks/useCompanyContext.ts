import { useQuery } from '@tanstack/react-query'
import { getActiveCompanyServerFn } from '../api/organization.server'

export interface CompanyCurrencyInfo {
  id: number
  code: string
  name: string
  symbol: string
  decimalPlaces: number
}

export interface CompanyCountryInfo {
  id: number
  iso2: string
  iso3: string
  name: string
  phoneCode: string
}

const DEFAULT_CURRENCY: CompanyCurrencyInfo = {
  id: 1,
  code: 'EGP',
  name: 'Egyptian Pound',
  symbol: 'E£',
  decimalPlaces: 2,
}

const DEFAULT_COUNTRY: CompanyCountryInfo = {
  id: 1,
  iso2: 'EG',
  iso3: 'EGY',
  name: 'Egypt',
  phoneCode: '+20',
}

export function useCompanyContext() {
  const { data: company, isLoading, error } = useQuery({
    queryKey: ['active-company-context'],
    queryFn: async () => {
      const res = await getActiveCompanyServerFn()
      return res
    },
    staleTime: 1000 * 60 * 15, // Cache for 15 minutes
  })

  const currency: CompanyCurrencyInfo = company?.defaultCurrency
    ? {
        id: company.defaultCurrency.id,
        code: company.defaultCurrency.code,
        name: company.defaultCurrency.name,
        symbol: company.defaultCurrency.symbol || company.defaultCurrency.code,
        decimalPlaces: company.defaultCurrency.decimalPlaces ?? 2,
      }
    : DEFAULT_CURRENCY

  const country: CompanyCountryInfo = company?.country
    ? {
        id: company.country.id,
        iso2: company.country.iso2,
        iso3: company.country.iso3,
        name: company.country.name,
        phoneCode: company.country.phoneCode || '+20',
      }
    : DEFAULT_COUNTRY

  return {
    company,
    currency,
    country,
    isLoading,
    error,
  }
}

export function useCompanyCurrency(): CompanyCurrencyInfo {
  const { currency } = useCompanyContext()
  return currency
}

export function useCompanyCountry(): CompanyCountryInfo {
  const { country } = useCompanyContext()
  return country
}

