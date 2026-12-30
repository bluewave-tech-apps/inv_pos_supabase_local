/**
 * Advanced Pricing, Governance, Sales Channel Resolution & Audit Types
 * Feature: 022-sales-pricing-channels
 * Single source of truth shared by Sales Management, POS, Pricing, Promotions & Sales Channels.
 */

export type ChannelResolutionStatus =
  | 'RESOLVED_USER_DEFAULT'
  | 'RESOLVED_ROLE_DEFAULT'
  | 'RESOLVED_COMPANY_DEFAULT'
  | 'RESOLVED_POS_TERMINAL'
  | 'CONFLICT_REQUIRES_SELECTION'
  | 'MANUAL_SELECTION_REQUIRED'

export interface AllowedChannelSummaryDTO {
  id: string
  code: string
  name: string
  channelTypeCode: string
  promotionChannelMap?: string | null
  isDefault: boolean
}

export interface ConflictingRoleDefaultDTO {
  roleId: string
  roleName: string
  channelId: string
  channelCode: string
  channelName: string
  priority: number
}

export interface EffectiveChannelResolutionDTO {
  status: ChannelResolutionStatus
  resolvedChannelId: string | null
  resolvedChannelCode: string | null
  resolvedChannelName: string | null
  resolutionSource: 'USER' | 'ROLE' | 'COMPANY' | 'POS_TERMINAL' | 'NONE'
  winningRoleId?: string | null
  winningRoleName?: string | null
  winningRolePriority?: number | null
  conflictingRoleDefaults?: ConflictingRoleDefaultDTO[]
  allowedChannels: AllowedChannelSummaryDTO[]
  canSwitchChannel: boolean
  explanation?: string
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

export type OverridePolicyScopeType =
  | 'COMPANY'
  | 'SALES_CHANNEL'
  | 'ROLE'
  | 'USER'
  | 'PRODUCT_CATEGORY'
  | 'PRODUCT'
  | 'PRODUCT_VARIANT'

export const OVERRIDE_POLICY_SCOPE_PRECEDENCE: Record<OverridePolicyScopeType, number> = {
  PRODUCT_VARIANT: 700,
  PRODUCT: 600,
  PRODUCT_CATEGORY: 500,
  USER: 400,
  ROLE: 300,
  SALES_CHANNEL: 200,
  COMPANY: 100,
} as const

export interface PriceOverridePolicyDTO {
  id: string
  companyId: string
  scopeType: OverridePolicyScopeType
  salesChannelId?: string | null
  salesChannelCode?: string | null
  salesChannelName?: string | null
  roleId?: string | null
  roleKey?: string | null
  roleName?: string | null
  employeeId?: string | null
  employeeName?: string | null
  categoryId?: string | null
  categoryName?: string | null
  productId?: string | null
  productCode?: string | null
  productName?: string | null
  productVariantId?: string | null
  variantSku?: string | null
  maxDiscountPercent: string
  maxAbsoluteReduction?: string | null
  allowPriceIncrease: boolean
  allowPriceDecrease: boolean
  isHardCap: boolean
  requireReason: boolean
  requireApprovalAboveLimit: boolean
  approvalPolicyId?: string | null
  validFrom: string
  validTo?: string | null
  isActive: boolean
  createdAt?: string
  updatedAt?: string
}

export interface EffectiveOverridePolicySummary {
  winningPolicyId: string | null
  winningScopeType: OverridePolicyScopeType | 'LEGACY_FALLBACK' | 'DEFAULT_DENY'
  effectiveMaxDiscountPercent: string
  effectiveMaxAbsoluteReduction: string | null
  allowPriceIncrease: boolean
  allowPriceDecrease: boolean
  requireReason: boolean
  requireApprovalAboveLimit: boolean
  approvalPolicyId: string | null
  hardCapApplied: boolean
  hardCapSources: Array<{
    policyId: string
    scopeType: OverridePolicyScopeType
    maxDiscountPercent: string
    maxAbsoluteReduction: string | null
  }>
  evaluatedPolicyCount: number
}

export type CustomerPricingMethod = 'FIXED_PRICE' | 'PERCENT_DISCOUNT' | 'FIXED_DISCOUNT'
export type CustomerPricingApprovalStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED'

export interface CustomerPricingRuleDTO {
  id: string
  companyId: string
  customerId?: string | null
  customerName?: string | null
  customerGroupId?: string | null
  customerGroupName?: string | null
  priceListId?: string | null
  priceListName?: string | null
  salesChannelId?: string | null
  salesChannelCode?: string | null
  salesChannelName?: string | null
  productId: string
  productCode?: string | null
  productName?: string | null
  productVariantId?: string | null
  variantSku?: string | null
  unitOfMeasureId: string
  unitOfMeasureCode?: string | null
  currencyId: number
  currencyCode?: string | null
  pricingMethod: CustomerPricingMethod
  fixedPrice?: string | null
  discountPercent?: string | null
  discountAmount?: string | null
  minQuantity: string
  maxQuantity?: string | null
  priority: number
  validFrom: string
  validTo?: string | null
  approvalStatus: CustomerPricingApprovalStatus
  versionNumber: number
  isActive: boolean
  notes?: string | null
  createdAt?: string
  updatedAt?: string
}

export interface CustomerPricingRuleVersionDTO {
  id: string
  ruleId: string
  companyId: string
  versionNumber: number
  changeAction: string
  snapshotPayload: any
  actorEmployeeId?: string | null
  actorName?: string | null
  notes?: string | null
  createdAt: string
}

export interface MinimumSellingPriceDTO {
  id: string
  companyId: string
  productId: string
  productCode?: string | null
  productName?: string | null
  productVariantId?: string | null
  variantSku?: string | null
  salesChannelId?: string | null
  salesChannelCode?: string | null
  salesChannelName?: string | null
  unitOfMeasureId: string
  unitOfMeasureCode?: string | null
  currencyId: number
  currencyCode?: string | null
  minSellingPrice: string
  allowVariantOverride: boolean
  requiresApprovalBelow: boolean
  approvalPolicyId?: string | null
  effectiveFrom: string
  effectiveTo?: string | null
  isActive: boolean
  createdAt?: string
  updatedAt?: string
}

export type MissingMinPriceBehavior = 'ALLOW' | 'WARN' | 'BLOCK'
export type MinPricePromoInteraction =
  | 'CAP_AT_MINIMUM'
  | 'BLOCK_REQUIRE_APPROVAL'
  | 'EXCLUDE_PROMO'
  | 'ALLOW_BELOW_MIN_WITH_PROMO'
export type FreeItemMinPricePolicy = 'EXEMPT_APPROVED_PROMO' | 'BLOCK_REQUIRE_APPROVAL'
export type DefaultRecalculationPolicy =
  | 'AUTO_RECALCULATE'
  | 'PROMPT_ON_OVERRIDE'
  | 'MANUAL_ONLY'

export type PriceAuditEventType =
  | 'MANUAL_PRICE_INCREASE'
  | 'MANUAL_PRICE_DECREASE'
  | 'DISCOUNT_OVERRIDE'
  | 'MINIMUM_PRICE_VIOLATION'
  | 'APPROVAL_REQUESTED'
  | 'APPROVAL_GRANTED'
  | 'APPROVAL_REJECTED'
  | 'PRICE_RECALCULATION'
  | 'CUSTOMER_PRICING_APPLIED'
  | 'PROMOTION_APPLIED'
  | 'PROMOTION_REMOVED'
  | 'PRICING_RULE_CHANGED'

export interface PriceChangeAuditFilterInput {
  companyId?: string
  dateFrom?: string
  dateTo?: string
  actorEmployeeId?: string
  roleId?: string
  productId?: string
  customerId?: string
  salesChannelId?: string
  salesOrderId?: string
  salesInvoiceId?: string
  eventType?: PriceAuditEventType
  approvalStatus?: string
  correlationId?: string
  page?: number
  pageSize?: number
}

export interface PriceChangeAuditEntryDTO {
  id: string
  companyId: string
  eventType: PriceAuditEventType
  actorEmployeeId: string
  actorName: string
  actorRoleContext: string[]
  salesChannelId?: string | null
  salesChannelCode?: string | null
  salesChannelName?: string | null
  customerId?: string | null
  customerName?: string | null
  productId?: string | null
  productName?: string | null
  productVariantId?: string | null
  salesOrderId?: string | null
  salesOrderNumber?: string | null
  salesOrderLineId?: string | null
  salesInvoiceId?: string | null
  salesInvoiceNumber?: string | null
  originalReferencePrice?: string | null
  previousPrice?: string | null
  requestedPrice?: string | null
  approvedPrice?: string | null
  finalPrice?: string | null
  discountPercent?: string | null
  minimumSellingPrice?: string | null
  priceListId?: string | null
  customerPricingRuleId?: string | null
  promotionId?: string | null
  overrideReason?: string | null
  approvalRequestId?: string | null
  approvalSource?: 'SALES_ORDER_APPROVAL' | 'POS_ACTION_APPROVAL' | null
  approverEmployeeId?: string | null
  approverName?: string | null
  pricingSnapshot?: any
  correlationId: string
  createdAt: string
}

export interface UnifiedPricingLineInput {
  lineId: string
  productId: string
  variantId?: string | null
  inventoryItemId?: string | null
  categoryId?: string | null
  unitOfMeasureId: string
  quantity: string
  requestedUnitPrice?: string | null
  requestedDiscountPercent?: string | null
  overrideReason?: string | null
  existingApprovalId?: string | null
  isGiftLine?: boolean
}

export interface UnifiedPricingContextInput {
  companyId: string
  actorEmployeeId: string
  salesChannelId?: string | null
  branchId?: string | null
  warehouseId?: string | null
  storeId?: string | null
  posTerminalId?: string | null
  customerId?: string | null
  customerGroupIds?: string[]
  currencyId: number
  currencyCode?: string
  transactionDate: string
  couponCodes?: string[]
  promotionCodes?: string[]
  existingOrderId?: string | null
  correlationId?: string
  evaluatePromotions?: boolean
  lines: UnifiedPricingLineInput[]
}

export type AppliedPricingSource =
  | 'CUSTOMER_RULE'
  | 'CUSTOMER_GROUP_RULE'
  | 'CUSTOMER_GROUP_DISCOUNT'
  | 'PRICE_LIST_VARIANT'
  | 'PRICE_LIST_PRODUCT'
  | 'CHANNEL_PRICE_LIST'
  | 'DEFAULT_FALLBACK'
  | 'MANUAL_OVERRIDE'

export interface UnifiedPricingLineResult {
  lineId: string
  status: 'RESOLVED' | 'MISSING_PRICE' | 'CONFLICT' | 'BLOCKED'
  referenceUnitPrice: string
  selectedPriceListId?: string | null
  selectedPriceListCode?: string | null
  selectedPriceListName?: string | null
  selectedPriceListVersionId?: string | null
  priceListItemId?: string | null
  quantityTierId?: string | null
  customerPricingRuleId?: string | null
  appliedPricingSource: AppliedPricingSource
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
    increasePercent: string
    varianceAmount: string
    effectiveMaxDiscountPercent: string
    effectiveMaxAbsoluteReduction?: string | null
    status: OverrideValidationStatus
    reason?: string | null
    approvalContextHash: string
    policyScope?: string
  } | null
  minimumSellingPrice?: {
    effectiveMinimumPrice: string | null
    sourceScope: 'VARIANT' | 'PRODUCT' | 'CHANNEL' | 'NONE'
    netUnitPricePreTax: string
    isViolation: boolean
    shortfallAmount: string
    approvalStatus: OverrideValidationStatus
    ruleId?: string | null
  } | null
  taxRatePercent: string
  taxInclusive: boolean
  taxAmount: string
  finalUnitPrice: string
  finalLineAmount: string
  warnings: string[]
  errorCode?: string | null
  explanation: string
  requiresApproval: boolean
  approvalReasons: Array<'PRICE_OVERRIDE' | 'MINIMUM_PRICE_EXCEPTION'>
  pricingCalculationVersion: string
}

export interface UnifiedPricingResult {
  calculationVersion: string
  correlationId: string
  salesChannelId: string | null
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

export interface ApprovalContextHashPayload {
  companyId: string
  customerId?: string | null
  salesChannelId?: string | null
  productId: string
  variantId?: string | null
  quantity: string
  unitOfMeasureId: string
  currencyId: number | string
  requestedUnitPrice: string
}

export interface SalesSettingsSummaryDTO {
  companyId: string
  companyDefaultSalesChannelId: string | null
  pricingSettings: {
    variantFallbackToProduct: boolean
    missingPriceBehavior: string
    customerGroupPricingEnabled: boolean
    quantityTiersEnabled: boolean
    requireCustomerChangeConfirmation: boolean
    allowPriceOverride: boolean
    requirePriceOverrideReason: boolean
    allowZeroPrice: boolean
    defaultPriceListId: string | null
    customerPricingEnabled: boolean
    customerPricingRequiresApproval: boolean
    defaultRecalculationPolicy: DefaultRecalculationPolicy
    missingMinPriceBehavior: MissingMinPriceBehavior
    minPricePromoInteraction: MinPricePromoInteraction
    freeItemMinPricePolicy: FreeItemMinPricePolicy
    allowSelfApprovalOverride: boolean
    allowSelfApprovalMinPrice: boolean
    priceAuditRetentionDays: number
  }
  salesChannels: Array<{
    id: string
    code: string
    name: string
    status: string
    channelTypeCode: string
    promotionChannelMap: string | null
    isCompanyDefault: boolean
  }>
  roles: Array<{
    id: string
    key: string
    name: string
    defaultSalesChannelId: string | null
    channelPriority: number
    allowedChannelIds: string[]
  }>
  overridePoliciesCount: number
  customerPricingRulesCount: number
  minimumSellingPricesCount: number
  recentAuditCount: number
}
