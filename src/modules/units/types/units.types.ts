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

