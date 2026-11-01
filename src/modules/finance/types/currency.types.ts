export interface CurrencyDTO {
  id: number
  code: string
  name: string
  symbol?: string | null
  decimalPlaces: number
  isActive: boolean
}

export interface CurrencyRateDTO {
  id: string
  fromCurrencyId: number
  toCurrencyId: number
  rate: string
  rateType: string
  source?: string | null
  effectiveFrom: string
  effectiveTo?: string | null
  createdAt: string
}

export interface EffectiveExchangeRateResult {
  fromCurrency: { id: number; code: string }
  toCurrency: { id: number; code: string }
  rate: string
  rateType: string
  documentDate: string
  effectiveFrom: string
  effectiveTo?: string | null
}

