/**
 * Centralized Pricing Engine & Channel Resolution Contracts
 * Feature: 022-sales-pricing-channels
 * Shared by Sales Management and POS modules (single source of truth).
 */

export type ChannelResolutionStatus =
  | 'RESOLVED_USER_DEFAULT'
  | 'RESOLVED_ROLE_DEFAULT'
  | 'RESOLVED_COMPANY_DEFAULT'
  | 'RESOLVED_POS_TERMINAL'
  | 'CONFLICT_REQUIRES_SELECTION'
  | 'MANUAL_SELECTION_REQUIRED'

export interface EffectiveChannelResolutionDTO {
  status: ChannelResolutionStatus
  resolvedChannelId: string | null
  resolvedChannelCode: string | null
  resolvedChannelName: string | null
  resolutionSource: 'USER' | 'ROLE' | 'COMPANY' | 'POS_TERMINAL' | 'NONE'
  winningRoleId?: string | null
  winningRolePriority?: number | null
  conflictingRoleDefaults?: Array<{
    roleId: string
    roleName: string
    channelId: string
    channelCode: string
    priority: number
  }>
  allowedChannels: Array<{
    id: string
    code: string
    name: string
    channelTypeCode: string
    isDefault: boolean
  }>
  canSwitchChannel: boolean
}

export type OverrideValidationStatus =
  | 'NONE'
  | 'WITHIN_LIMIT'
  | 'APPROVAL_REQUIRED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'BLOCKED'

export interface UnifiedPricingLineInput {
  lineId: string
  productId: string
  variantId?: string | null
  inventoryItemId?: string | null
  unitOfMeasureId: string
  quantity: string
  requestedUnitPrice?: string | null
  requestedDiscountPercent?: string | null
  overrideReason?: string | null
  existingApprovalId?: string | null
}

export interface UnifiedPricingContextInput {
  companyId: string
  actorEmployeeId: string
  salesChannelId: string
  branchId: string
  warehouseId?: string | null
  storeId?: string | null
  posTerminalId?: string | null
  customerId?: string | null
  customerGroupIds?: string[]
  currencyId: number
  transactionDate: string
  couponCodes?: string[]
  promotionCodes?: string[]
  existingOrderId?: string | null
  lines: UnifiedPricingLineInput[]
}

export interface UnifiedPricingLineResult {
  lineId: string
  status: 'RESOLVED' | 'MISSING_PRICE' | 'CONFLICT' | 'BLOCKED'
  referenceUnitPrice: string
  selectedPriceListId?: string | null
  selectedPriceListCode?: string | null
  selectedPriceListVersionId?: string | null
  priceListItemId?: string | null
  customerPricingRuleId?: string | null
  appliedPricingSource:
    | 'CUSTOMER_RULE'
    | 'CUSTOMER_GROUP_RULE'
    | 'PRICE_LIST_VARIANT'
    | 'PRICE_LIST_PRODUCT'
    | 'CHANNEL_PRICE_LIST'
    | 'DEFAULT_FALLBACK'
    | 'MANUAL_OVERRIDE'
  appliedPromotions: Array<{
    promotionId: string
    code: string
    name: string
    allocatedDiscount: string
  }>
  lineDiscountAmount: string
  allocatedOrderDiscountAmount: string
  manualOverride?: {
    direction: 'INCREASE' | 'DECREASE' | 'NONE'
    requestedUnitPrice: string
    discountPercent: string
    varianceAmount: string
    effectiveMaxDiscountPercent: string
    effectiveMaxAbsoluteReduction?: string | null
    status: OverrideValidationStatus
    reason?: string | null
    approvalContextHash: string
  } | null
  minimumSellingPrice?: {
    effectiveMinimumPrice: string | null
    sourceScope: 'VARIANT' | 'PRODUCT' | 'CHANNEL' | 'NONE'
    netUnitPricePreTax: string
    isViolation: boolean
    shortfallAmount: string
    approvalStatus: OverrideValidationStatus
  } | null
  taxRatePercent: string
  taxAmount: string
  finalUnitPrice: string
  finalLineAmount: string
  warnings: string[]
  requiresApproval: boolean
  approvalReasons: Array<'PRICE_OVERRIDE' | 'MINIMUM_PRICE_EXCEPTION'>
  pricingCalculationVersion: string
}

export interface UnifiedPricingResult {
  calculationVersion: string
  correlationId: string
  salesChannelId: string
  currencyId: number
  currencyCode: string
  subtotal: string
  promotionDiscountTotal: string
  manualDiscountTotal: string
  taxTotal: string
  grandTotal: string
  requiresApproval: boolean
  hasBlockingErrors: boolean
  lines: UnifiedPricingLineResult[]
  rejectedPromotions: Array<{
    promotionId: string
    code: string
    name: string
    reason: string
  }>
  couponValidationResults: Array<{
    code: string
    isValid: boolean
    reason?: string
  }>
}
