/**
 * Enterprise Products Module Domain Types
 * Feature: 004-products-module
 * @module modules/products/types/products.types
 */

export type ProductType =
  | 'STOCKABLE'
  | 'CONSUMABLE'
  | 'SERVICE'
  | 'DIGITAL'
  | 'BUNDLE'
  | 'KIT'

export type ProductStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'ACTIVE'
  | 'INACTIVE'
  | 'ARCHIVED'
  | 'REJECTED'

export type BarcodeType = 'EAN13' | 'UPC_A' | 'CODE128' | 'QR_CODE'

export type AttributeDisplayType =
  | 'SELECT'
  | 'COLOR_SWATCH'
  | 'RADIO'
  | 'BUTTON_GROUP'

export type ApprovalActionType =
  | 'SUBMIT'
  | 'APPROVE'
  | 'REJECT'
  | 'ACTIVATE'
  | 'DEACTIVATE'
  | 'ARCHIVE'

// =============================================================================
// CATEGORY & BRAND TYPES
// =============================================================================

export interface ProductCategoryDto {
  id: string
  companyId: string
  parentCategoryId?: string | null
  parentCategoryName?: string | null
  code: string
  name: string
  nameAr?: string | null
  description?: string | null
  imageUrl?: string | null
  sortOrder: number
  isActive: boolean
  productCount?: number
  children?: ProductCategoryDto[]
  createdAt: string
  updatedAt: string
}

export interface BrandDto {
  id: string
  companyId: string
  code: string
  name: string
  nameAr?: string | null
  description?: string | null
  logoUrl?: string | null
  website?: string | null
  isActive: boolean
  productCount?: number
  createdAt: string
  updatedAt: string
}

// =============================================================================
// PRODUCT MASTER TYPES
// =============================================================================

export interface ProductImageDto {
  id: string
  productId: string
  publicUrl: string
  fileName: string
  mimeType: string
  fileSizeBytes: number
  sortOrder: number
  isPrimary: boolean
  createdAt: string
}

export interface ProductSummaryDto {
  id: string
  companyId: string
  productCode: string
  name: string
  nameAr?: string | null
  categoryId: string
  categoryName: string
  brandId?: string | null
  brandName?: string | null
  productType: ProductType
  status: ProductStatus
  hasVariants: boolean
  baseUomId: string
  baseUomCode: string
  baseUomName: string
  primarySku: string
  imageUrl?: string | null
  galleryUrls: string[]
  imageCount: number
  variantCount: number
  createdAt: string
  updatedAt: string
}

export interface ProductDetailDto extends ProductSummaryDto {
  description?: string | null
  defaultTaxId?: string | null
  defaultTaxRate?: string | null
  defaultTaxName?: string | null
  storageConditionId?: number | null
  storageConditionName?: string | null
  isFragile: boolean
  requiresRefrigeration: boolean
  minStorageTemp?: number | null
  maxStorageTemp?: number | null
  trackExpiration: boolean
  trackBatchLot: boolean
  trackSerialNumber: boolean
  galleryUrls: string[]
  images: ProductImageDto[]
  createdByEmployeeId?: string | null
  createdByName?: string | null
  updatedByEmployeeId?: string | null
  configuredAttributes?: ProductConfiguredAttributeDto[]
}

// =============================================================================
// ATTRIBUTES & VARIANTS TYPES
// =============================================================================

export interface ProductAttributeValueDto {
  id: string
  attributeId: string
  code: string
  value: string
  valueAr?: string | null
  colorHex?: string | null
  sortOrder: number
  isActive: boolean
}

export interface ProductAttributeDto {
  id: string
  companyId: string
  code: string
  name: string
  nameAr?: string | null
  displayType: AttributeDisplayType
  uomCategoryId?: number | null
  uomCategoryName?: string | null
  isActive: boolean
  values: ProductAttributeValueDto[]
}

export interface ProductConfiguredAttributeDto {
  id: string
  productId: string
  attributeId: string
  attributeCode: string
  attributeName: string
  attributeNameAr?: string | null
  displayType: AttributeDisplayType
  uomCategoryId?: number | null
  sortOrder: number
  values: ProductAttributeValueDto[]
}

export interface ProductVariantDto {
  id: string
  productId: string
  companyId: string
  variantCode: string
  variantName: string
  variantNameAr?: string | null
  sku: string
  taxId?: string | null
  taxAssignmentMode?: 'INHERIT' | 'OVERRIDE'
  taxName?: string | null
  taxRate?: string | null
  baseUomId?: string | null
  baseUomName?: string | null
  imageUrl?: string | null
  isActive: boolean
  attributeValues: {
    attributeId: string
    attributeName: string
    attributeValueId: string
    value: string
    valueAr?: string | null
    colorHex?: string | null
  }[]
  createdAt: string
  updatedAt: string
}

export interface MatrixCombinationPreviewDto {
  variantCode: string
  variantName: string
  suggestedSku: string
  attributeValueIds: string[]
  attributesSummary: {
    attributeName: string
    value: string
    colorHex?: string | null
  }[]
}

// =============================================================================
// SKU & BARCODE TYPES
// =============================================================================

export interface SkuHistoryItemDto {
  id: string
  productId: string
  variantId?: string | null
  sku: string
  normalizedSku: string
  isCurrent: boolean
  effectiveFrom: string
  effectiveTo?: string | null
  changeReason?: string | null
  changedByEmployeeId?: string | null
  changedByEmployeeName?: string | null
  createdAt: string
}

export interface BarcodeDto {
  id: string
  productId: string
  variantId?: string | null
  barcode: string
  barcodeType: BarcodeType
  uomId?: string | null
  uomName?: string | null
  isPrimary: boolean
  isActive: boolean
  createdAt: string
}

export interface BarcodeResolutionResultDto {
  matched: boolean
  productId: string
  productCode: string
  productName: string
  variantId?: string | null
  variantName?: string | null
  sku: string
  barcode: string
  barcodeType: BarcodeType
  uomId: string
  uomName: string
  conversionFactorToBase: string
}

// =============================================================================
// UNIT CONVERSION & APPROVAL HISTORY TYPES
// =============================================================================

export interface ProductUnitConversionDto {
  id: string
  companyId: string
  productId: string
  variantId?: string | null
  fromUomId: string
  fromUomCode: string
  fromUomName: string
  toUomId: string
  toUomCode: string
  toUomName: string
  conversionFactor: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface UomOptionDto {
  id: string
  code: string
  name: string
  symbol: string | null
  categoryId: number
  categoryName: string
  isBaseUnit: boolean
  decimalPlaces: number
  factorToBase: string
}

export interface ProductLifecycleTransitionResult {
  success: boolean
  id: string
  status: ProductStatus
}

export interface ProductApprovalHistoryDto {
  id: string
  companyId: string
  productId: string
  action: ApprovalActionType
  fromStatus: ProductStatus
  toStatus: ProductStatus
  performedByEmployeeId: string
  performedByEmployeeName?: string | null
  comments?: string | null
  createdAt: string
}

// =============================================================================
// BULK IMPORT & EXPORT TYPES
// =============================================================================

export interface BulkImportPreviewRowDto {
  rowNumber: number
  productCode: string
  name: string
  nameAr?: string | null
  categoryCode: string
  brandCode?: string | null
  productType: ProductType
  primarySku: string
  baseUomCode: string
  isValid: boolean
  errors: string[]
}

export interface BulkImportResultDto {
  totalRows: number
  validRows: number
  invalidRows: number
  importedCount: number
  errors: { row: number; column?: string; message: string }[]
}

export interface DryRunValidationResultDto {
  totalRows: number
  validRowsCount: number
  invalidRowsCount: number
  isValid: boolean
  previewRows: BulkImportPreviewRowDto[]
}

export interface ImportExecutionSummaryDto {
  success: boolean
  createdCount: number
  failedCount: number
  durationMs: number
}

export interface ExportCatalogResultDto {
  csvContent: string
  rowCount: number
  fileName: string
}

export interface ExportCatalogCountDto {
  rowCount: number
  resolvedCategoryCount: number
}
