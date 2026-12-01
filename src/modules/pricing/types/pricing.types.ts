/**
 * Centralized Pricing Engine & Price Lists Domain Types
 * Feature: 012-price-list-engine
 * @module modules/pricing/types/pricing.types
 */

export type PriceListType =
  | 'RETAIL'
  | 'WHOLESALE'
  | 'CUSTOMER'
  | 'CHANNEL'
  | 'PROMOTION'
  | 'BRANCH'
  | 'STORE'

export type PriceListStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED'

export type VersionStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'RETIRED'

export type ScopeType =
  | 'CUSTOMER'
  | 'CUSTOMER_GROUP'
  | 'POS_TERMINAL'
  | 'STORE'
  | 'BRANCH'
  | 'SALES_CHANNEL'
  | 'COMPANY'

export type PriceSource =
  | 'VARIANT'
  | 'PRODUCT_FALLBACK'
  | 'DEFAULT_FALLBACK'
  | 'MANUAL'

export type ResolutionStatus =
  | 'RESOLVED'
  | 'MISSING_PRICE'
  | 'INVALID_CONTEXT'
  | 'CONFLICT'
  | 'MANUAL_OVERRIDE_REQUIRED'

export type MissingPriceBehavior =
  | 'BLOCK_SALE'
  | 'FALLBACK_TO_DEFAULT'
  | 'ALLOW_MANUAL_PRICE'

export type VersionActionType =
  | 'CREATED'
  | 'UPDATED'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'PUBLISHED'
  | 'RETIRED'
  | 'ITEMS_IMPORTED'

/**
 * Specificity Hierarchy Ranking Map
 * Enforces highest specificity priority: Customer (700) down to Company (100)
 */
export const SPECIFICITY_RANKS: Record<ScopeType, number> = {
  CUSTOMER: 700,
  CUSTOMER_GROUP: 600,
  POS_TERMINAL: 500,
  STORE: 400,
  BRANCH: 300,
  SALES_CHANNEL: 200,
  COMPANY: 100,
} as const

export interface PriceListDTO {
  id: string
  companyId: string
  code: string
  name: string
  description?: string | null
  type: PriceListType
  status: PriceListStatus
  allowManualOverride: boolean
  isDefault: boolean
  createdByEmployeeId?: string | null
  updatedByEmployeeId?: string | null
  createdAt: string
  updatedAt: string
  archivedAt?: string | null
  versionsCount?: number
  activeVersionId?: string | null
  activeVersionNumber?: number | null
  currencyId?: string | null
  currencyCode?: string | null
  activeAssignmentsCount?: number
}

export interface PriceListDisableImpactDTO {
  priceListId: string
  code: string
  name: string
  status: PriceListStatus
  isCompanyDefault: boolean
  activeChannelAssignmentsCount: number
  activeOtherAssignmentsCount: number
  posTerminalDefaultsCount: number
  customerGroupDefaultsCount: number
  totalActiveReferences: number
  canDisable: boolean
  blockReason: string | null
}

export interface PriceListVersionDTO {
  id: string
  priceListId: string
  versionNumber: number
  currencyId: string
  currencyCode?: string
  status: VersionStatus
  effectiveFrom: string
  taxInclusive: boolean
  notes?: string | null
  createdByEmployeeId?: string | null
  submittedByEmployeeId?: string | null
  submittedAt?: string | null
  approvedByEmployeeId?: string | null
  approvedAt?: string | null
  publishedByEmployeeId?: string | null
  publishedAt?: string | null
  createdAt: string
  updatedAt: string
  itemsCount?: number
}

export interface PriceListItemDTO {
  id: string
  priceListVersionId: string
  productId: string
  productCode?: string
  productName?: string
  productVariantId?: string | null
  variantCode?: string | null
  variantName?: string | null
  sku?: string | null
  barcode?: string | null
  unitOfMeasureId: string
  unitOfMeasureCode?: string
  unitOfMeasureName?: string
  unitPrice: string // Decimal(18, 4) represented as string
  isActive: boolean
  createdAt: string
  updatedAt: string
  quantityTiers?: PriceListQuantityTierDTO[]
}

export interface PricingCatalogEntryDTO {
  key: string
  kind: 'PRODUCT' | 'VARIANT'
  productId: string
  productVariantId: string | null
  productCode: string
  productName: string
  variantCode: string | null
  variantName: string | null
  sku: string
  barcodes: string[]
  categoryName: string
  baseUomId: string
  baseUomCode: string
  baseUomName: string
  attributesSummary: string | null
}

export interface PricingUomOptionDTO {
  id: string
  code: string
  name: string
  symbol: string | null
  isBaseUnit: boolean
  categoryName: string
}

export interface PricingProductUomConversionDTO {
  id: string
  productId: string
  variantId: string | null
  fromUomId: string
  toUomId: string
  toUomCode: string
  toUomName: string
  conversionFactor: string
}

export interface PricingCatalogLookupResponseDTO {
  entries: PricingCatalogEntryDTO[]
  uoms: PricingUomOptionDTO[]
  conversions: PricingProductUomConversionDTO[]
}

export interface PriceListQuantityTierDTO {
  id: string
  priceListItemId: string
  tierSequence: number
  minQuantity: string // Decimal(18, 4)
  maxQuantity?: string | null // Decimal(18, 4), null represents infinity
  unitPrice: string // Decimal(18, 4)
  createdAt: string
  updatedAt: string
}

export interface PriceListAssignmentDTO {
  id: string
  companyId: string
  priceListId: string
  priceListCode?: string
  priceListName?: string
  priceListStatus?: PriceListStatus
  scopeType: ScopeType
  targetId?: string | null
  targetName?: string | null
  salesChannelId?: string | null
  isDefault?: boolean
  specificityRank: number
  priority: number
  validFrom: string
  validTo?: string | null
  isActive: boolean
  createdByEmployeeId?: string | null
  createdAt: string
  updatedAt: string
}

export type PricingJsonValue =
  | string
  | number
  | boolean
  | null
  | PricingJsonValue[]
  | { [key: string]: PricingJsonValue }

export interface PriceListVersionHistoryDTO {
  id: string
  priceListId: string
  priceListVersionId?: string | null
  action: VersionActionType
  actorEmployeeId?: string | null
  actorEmployeeName?: string | null
  notes?: string | null
  diffPayload?: { [key: string]: PricingJsonValue } | null
  createdAt: string
}

export interface PricingSettingDTO {
  id: string
  companyId: string
  variantFallbackToProduct: boolean
  missingPriceBehavior: MissingPriceBehavior
  customerGroupPricingEnabled: boolean
  customerPricingEnabled?: boolean
  quantityTiersEnabled: boolean
  requireCustomerChangeConfirmation: boolean
  allowPriceOverride: boolean
  requirePriceOverrideReason: boolean
  allowZeroPrice: boolean
  offlinePricingEnabled: boolean
  offlinePricingTtlHours: number
  defaultPriceListId?: string | null
  createdAt: string
  updatedAt: string
}

export interface PricingSnapshotDTO {
  priceListId: string
  priceListCode: string
  priceListName: string
  versionId: string
  versionNumber: number
  priceListItemId: string
  quantityTierId?: string | null
  baseUnitPrice: string
  tierUnitPrice?: string | null
  finalUnitPrice: string
  currencyId: string
  currencyCode: string
  taxInclusive: boolean
  priceSource: PriceSource
  specificityRank: number
  assignmentScope: string
  targetEntityId?: string | null
  resolvedAt: string
}

export interface PricingResolutionContext {
  companyId: string
  productId: string
  variantId?: string | null
  unitOfMeasureId: string
  quantity: string
  customerId?: string | null
  customerGroupIds?: string[]
  salesChannelId?: string | null
  branchId?: string | null
  storeId?: string | null
  posTerminalId?: string | null
  transactionTimestamp?: string
  currencyId?: string | null
  allowManualOverride?: boolean
  manualPrice?: string | null
  manualPriceReason?: string | null
}

export interface PricingResolutionResult {
  status: ResolutionStatus
  priceListId?: string | null
  priceListCode?: string | null
  priceListName?: string | null
  versionId?: string | null
  versionNumber?: number | null
  priceListItemId?: string | null
  productId: string
  variantId?: string | null
  unitOfMeasureId: string
  requestedQuantity: string
  normalizedQuantity: string
  baseUnitPrice: string
  quantityTierId?: string | null
  quantityTierUnitPrice?: string | null
  finalUnitPrice: string
  currencyId: string
  currencyCode: string
  taxInclusive: boolean
  priceSource: PriceSource
  specificityRank?: number | null
  appliedScope?: string | null
  appliedPriority?: number | null
  pricingTimestamp: string
  warnings: string[]
  errorCode?: string | null
  explanation: string
  snapshot?: PricingSnapshotDTO | null
}

export interface BulkPricingResolutionRequest {
  companyId: string
  customerId?: string | null
  customerGroupIds?: string[]
  salesChannelId?: string | null
  branchId?: string | null
  storeId?: string | null
  posTerminalId?: string | null
  transactionTimestamp?: string
  currencyId?: string | null
  lines: Array<{
    lineId: string
    productId: string
    variantId?: string | null
    unitOfMeasureId: string
    quantity: string
    manualPrice?: string | null
    manualPriceReason?: string | null
  }>
}

export interface BulkPricingResolutionResult {
  overallStatus: 'SUCCESS' | 'PARTIAL_FAILURE' | 'CONFLICT'
  resolvedCount: number
  failedCount: number
  results: Array<{
    lineId: string
    result: PricingResolutionResult
  }>
}

export interface PricingDiagnosticCandidate {
  assignmentId: string
  priceListId: string
  priceListCode: string
  priceListName: string
  scopeType: ScopeType
  targetId?: string | null
  specificityRank: number
  priority: number
  isEffective: boolean
  rejectionReason?: string
}

export interface PricingSimulationResult {
  context: PricingResolutionContext
  resolution: PricingResolutionResult
  diagnostics: {
    evaluatedAssignments: PricingDiagnosticCandidate[]
    selectedAssignment?: PricingDiagnosticCandidate | null
    selectedVersion?: PriceListVersionDTO | null
    itemPriceFound: boolean
    matchedTier?: PriceListQuantityTierDTO | null
    conflictDetected: boolean
    executionTimeMs: number
  }
}
