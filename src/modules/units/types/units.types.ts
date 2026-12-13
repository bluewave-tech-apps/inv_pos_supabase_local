export interface UnitCategoryDTO {
  id: number
  code: string
  name: string
  description?: string | null
  isActive: boolean
}

export interface UnitOfMeasureDTO {
  id: string
  categoryId: number
  code: string
  name: string
  symbol?: string | null
  isBaseUnit: boolean
  factorToBase: string
  decimalPlaces: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type UnitUsageCategoryKey =
  | 'catalog_products'
  | 'inventory_transfers'
  | 'purchasing'
  | 'sales_pricing'
  | 'fulfillment_returns'

export interface UnitUsageItem {
  key: string
  count: number
}

export interface UnitUsageCategory {
  key: UnitUsageCategoryKey
  total: number
  items: UnitUsageItem[]
}

export interface UnitUsageBreakdown {
  unitId: string
  isUsed: boolean
  totalReferences: number
  categories: UnitUsageCategory[]
}

export interface UnitOfMeasureDetailDTO extends UnitOfMeasureDTO {
  categoryCode: string
  categoryName: string
  usage: UnitUsageBreakdown
}

export interface UnitConversionResult {
  sourceUnit: {
    id: string
    code: string
    factorToBase: string
  }
  targetUnit: {
    id: string
    code: string
    factorToBase: string
  }
  originalQuantity: string
  convertedQuantity: string
  categoryId: number
}

