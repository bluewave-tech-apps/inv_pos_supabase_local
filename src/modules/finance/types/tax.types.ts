export interface TaxJurisdictionDTO {
  id: string
  countryId: number
  code: string
  name: string
  isActive: boolean
  createdAt: string
}

export interface TaxDTO {
  id: string
  jurisdictionId: string
  taxTypeId: number
  taxCategoryId: number
  code: string
  name: string
  isCompound: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface TaxRateDTO {
  id: string
  taxId: string
  rate: string
  effectiveFrom: string
  effectiveTo?: string | null
  createdAt: string
}

export interface EffectiveTaxRateResult {
  tax: { id: string; code: string; name: string }
  jurisdiction: { id: string; code: string }
  rate: string // Percentage rate (e.g. 14.000000)
  documentDate: string
  effectiveFrom: string
  effectiveTo?: string | null
}

