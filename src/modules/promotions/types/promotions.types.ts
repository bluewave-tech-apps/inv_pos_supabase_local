/**
 * Promotion & Coupon Engine TypeScript DTOs, Enums, and Interfaces
 * Feature: 013-promotion-coupon-engine
 * @module modules/promotions/types/promotions.types
 */

export type SalesChannel =
  | 'POS'
  | 'ONLINE'
  | 'MOBILE_APP'
  | 'INTERNAL_SALES'
  | 'PHONE_ORDER'
  | 'MARKETPLACE'
  | 'B2B'
  | 'SOCIAL_COMMERCE'

export type PromotionType =
  | 'PERCENTAGE_DISCOUNT'
  | 'FIXED_DISCOUNT'
  | 'BUY_X_GET_Y'
  | 'BUY_X_GET_DISCOUNT'
  | 'BUNDLE_DEAL'
  | 'SPEND_X_GET_DISCOUNT'
  | 'VOLUME_TIER_DISCOUNT'
  | 'FREE_GIFT'
  | 'COUPON_BASED'

export type PromotionChannelType =
  | 'POS'
  | 'ONLINE_STORE'
  | 'MOBILE_APP'
  | 'DIRECT_SALES'
  | 'B2B_WHOLESALE'
  | 'ALL'

export type PromotionDiscountAllocationType =
  | 'PER_LINE'
  | 'PROPORTIONAL_INVOICE'
  | 'HIGHEST_PRICE_ITEM'
  | 'LOWEST_PRICE_ITEM'

export type GiftOutOfStockBehavior =
  | 'SKIP_GIFT'
  | 'BLOCK_PROMOTION'
  | 'SUBSTITUTE'
  | 'ASK_CASHIER'

export type FallbackCalculationBehavior =
  | 'BLOCK_PROMOTION'
  | 'USE_LAST_SYNCED_SNAPSHOT'
  | 'ALLOW_MANUAL_SUPERVISOR'

export type CalculationResultStatus =
  | 'SUCCESS'
  | 'NO_PROMOTIONS_MATCHED'
  | 'COUPON_INVALID'
  | 'OUT_OF_STOCK_GIFT'
  | 'FALLBACK_APPLIED'
  | 'ERROR'

export interface PromotionCartLineInput {
  lineId: string
  inventoryItemId: string
  productId?: string | null
  variantId?: string | null
  categoryId?: string | null
  brandId?: string | null
  quantity: string | number
  unitPrice: string | number
  lineSubtotal: string | number
}

export interface PromotionEvaluationContext {
  companyId: string
  branchId?: string | null
  storeId?: string | null
  warehouseId?: string | null
  posTerminalId?: string | null
  channel: PromotionChannelType | string
  salesChannelId?: string | null
  salesChannelCode?: string | null
  customerId?: string | null
  customerGroupId?: string | null
  customerTagIds?: string[]
  customerTagCodes?: string[]
  priceListId?: string | null
  evaluatedAt?: string | Date
  lines: PromotionCartLineInput[]
  [key: string]: unknown
}

export type PromotionStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'PAUSED'
  | 'EXPIRED'
  | 'REJECTED'
  | 'ARCHIVED'

export type ConditionGroupOperator = 'ALL' | 'ANY' | 'NONE'

export type ConditionCategory =
  | 'PRODUCT'
  | 'QUANTITY'
  | 'CART'
  | 'CUSTOMER'
  | 'CHANNEL'
  | 'ORGANIZATION'
  | 'DATETIME'
  | 'PAYMENT'
  | 'DELIVERY'
  | 'COUPON'

export type ConditionOperator =
  | 'EQ'
  | 'NEQ'
  | 'GT'
  | 'GTE'
  | 'LT'
  | 'LTE'
  | 'BETWEEN'
  | 'IN'
  | 'NOT_IN'
  | 'CONTAINS'
  | 'IS_TRUE'
  | 'IS_FALSE'

export type RewardKind =
  | 'PERCENTAGE'
  | 'FIXED_AMOUNT'
  | 'FIXED_UNIT_PRICE'
  | 'BUY_X_GET_Y'
  | 'VOLUME_TIER'
  | 'SPEND_THRESHOLD'
  | 'BUNDLE'
  | 'SHIPPING_DISCOUNT'
  | 'PAYMENT_DISCOUNT'
  | 'CASHBACK'
  | 'LOYALTY_MULTIPLIER'

export type ApplicationLevel = 'ITEM' | 'QUANTITY' | 'ORDER' | 'SHIPPING' | 'GIFT'

export type RewardDiscountType = 'FREE' | 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FIXED_PRICE'

export type SelectionPolicy = 'CHEAPEST' | 'HIGHEST_PRICED' | 'EXACT_MATCH'

export type ScopeRuleMode = 'ALL' | 'INCLUDE' | 'EXCLUDE'

export type ScopeTargetType =
  | 'COMPANY'
  | 'BRANCH'
  | 'STORE'
  | 'POS_TERMINAL'
  | 'WAREHOUSE'
  | 'CUSTOMER'
  | 'CUSTOMER_GROUP'
  | 'PRODUCT'
  | 'PRODUCT_VARIANT'
  | 'CATEGORY'
  | 'BRAND'

export type StackingPolicy =
  | 'EXCLUSIVE'
  | 'STACKABLE'
  | 'SAME_GROUP_EXCLUSIVE'
  | 'PRODUCT_LEVEL'
  | 'ORDER_LEVEL'
  | 'SHIPPING_LEVEL'

export type StackingTieBreaker =
  | 'BEST_DISCOUNT'
  | 'HIGHEST_PRIORITY'
  | 'FIRST_ELIGIBLE'
  | 'COMBINE_WHEN_ALLOWED'

export type CouponType =
  | 'PUBLIC_COUPON'
  | 'PRIVATE_COUPON'
  | 'UNIQUE_COUPON'
  | 'SINGLE_USE'
  | 'MULTI_USE'
  | 'FIRST_ORDER'
  | 'REFERRAL'
  | 'GIFT_COUPON'
  | 'EMPLOYEE_COUPON'
  | 'CAMPAIGN_COUPON'

export type CouponGenerationStrategy =
  | 'MANUAL'
  | 'AUTOMATIC'
  | 'BULK_RANDOM'
  | 'BULK_PATTERN'

export type CouponStatus = 'ACTIVE' | 'DISABLED' | 'EXPIRED' | 'DEPLETED'

export type CouponReservationStatus = 'RESERVED' | 'REDEEMED' | 'RELEASED' | 'EXPIRED'

export type PromotionReturnPolicy =
  | 'RETURN_ALL'
  | 'RECALCULATE_ELIGIBILITY'
  | 'KEEP_GIFT'
  | 'DEDUCT_GIFT_VALUE'

export type PosUnavailableFallback = 'ALLOW_SALE_WITHOUT_PROMOS' | 'BLOCK_PROMO_CHECKOUT'

export type SpendThresholdBasis = 'BEFORE_DISCOUNTS' | 'AFTER_PRODUCT_DISCOUNTS'

export interface ConditionLeafDTO {
  id?: string
  conditionCategory: ConditionCategory
  fieldKey: string
  operator: ConditionOperator
  value:
    | string
    | number
    | boolean
    | Array<string | number>
    | { min: string | number; max: string | number }
  sortOrder: number
}

export interface ConditionGroupDTO {
  id?: string
  logicalOperator: ConditionGroupOperator
  sortOrder: number
  conditions: ConditionLeafDTO[]
  groups: ConditionGroupDTO[]
}

export interface BundleComponentDTO {
  productId?: string
  variantId?: string
  categoryId?: string
  minQuantity: string
  isOptional: boolean
}

export interface PromotionRewardDTO {
  id?: string
  rewardKind: RewardKind
  applicationLevel: ApplicationLevel
  discountPercent?: string | null
  discountAmount?: string | null
  maxRewardAmount?: string | null
  minQuantity?: string | null
  maxQuantity?: string | null
  minSpendAmount?: string | null
  buyQuantity?: string | null
  getQuantity?: string | null
  rewardDiscountType?: RewardDiscountType | null
  rewardDiscountValue?: string | null
  isRepeatable: boolean
  maxRewardsPerOrder?: number | null
  maxRewardsPerCustomer?: number | null
  selectionPolicy?: SelectionPolicy | null
  sameProductOnly: boolean
  includeAlreadyDiscounted: boolean
  targetProductId?: string | null
  targetVariantId?: string | null
  targetCategoryId?: string | null
  targetBrandId?: string | null
  rewardProductId?: string | null
  rewardVariantId?: string | null
  rewardCategoryId?: string | null
  bundleComponents?: BundleComponentDTO[] | null
  sortOrder: number
}

export interface PromotionScopeRuleDTO {
  id?: string
  ruleMode: ScopeRuleMode
  targetType: ScopeTargetType
  targetId?: string | null
  targetLabel?: string | null
}

export interface PromotionExclusionDTO {
  id?: string
  productId?: string | null
  productVariantId?: string | null
  categoryId?: string | null
  brandId?: string | null
}

export interface PromotionStackingRuleDTO {
  id?: string
  stackingPolicy: StackingPolicy
  stackingGroup?: string | null
  tieBreaker: StackingTieBreaker
  maxPromotionsPerOrder?: number | null
  maxPromotionsPerLine?: number | null
  allowWithManualDiscount: boolean
  allowGiftAdditionalDiscount: boolean
}

export interface PromotionScheduleDTO {
  id?: string
  daysOfWeek: number[]
  startTimeLocal?: string | null
  endTimeLocal?: string | null
  holidayTag?: string | null
}

export interface PromotionVersionDTO {
  id: string
  promotionId: string
  versionNumber: number
  status: PromotionStatus
  isLocked: boolean
  startAt: string
  endAt: string
  timezone: string
  priority: number
  isAutomatic: boolean
  maxUsageTotal?: number | null
  maxUsagePerCustomer?: number | null
  maxDiscountAmount?: string | null
  spendThresholdBasis: SpendThresholdBasis
  linkedPriceListId?: string | null
  linkedPriceListVersionId?: string | null
  configMetadata?: Record<string, unknown> | null
  createdByEmployeeId: string
  submittedByEmployeeId?: string | null
  submittedAt?: string | null
  approvedByEmployeeId?: string | null
  approvedAt?: string | null
  rejectedByEmployeeId?: string | null
  rejectedAt?: string | null
  rejectionReason?: string | null
  publishedByEmployeeId?: string | null
  publishedAt?: string | null
  createdAt: string
  updatedAt: string
  channels: SalesChannel[]
  scopes: PromotionScopeRuleDTO[]
  exclusions: PromotionExclusionDTO[]
  conditionTree?: ConditionGroupDTO | null
  rewards: PromotionRewardDTO[]
  stackingRule?: PromotionStackingRuleDTO | null
  schedules: PromotionScheduleDTO[]
}

export interface PromotionDTO {
  id: string
  companyId: string
  code: string
  name: string
  description?: string | null
  internalNotes?: string | null
  promotionType: PromotionType
  status: PromotionStatus
  currentVersionId?: string | null
  publishedVersionId?: string | null
  priority: number
  isAutomatic: boolean
  requiresApproval: boolean
  currencyId: number
  currencyCode?: string
  createdByEmployeeId: string
  createdByName?: string
  approvedByEmployeeId?: string | null
  approvedByName?: string | null
  publishedAt?: string | null
  archivedAt?: string | null
  createdAt: string
  updatedAt: string
  currentVersion?: PromotionVersionDTO | null
  publishedVersion?: PromotionVersionDTO | null
  versions?: PromotionVersionDTO[]
}

export interface PromotionListResultDTO {
  items: PromotionDTO[]
  total: number
  page: number
  pageSize: number
}

export interface AppliedPromotionBreakdownDTO {
  promotionId: string
  promotionCode: string
  promotionName: string
  promotionVersionId: string
  versionNumber: number
  promotionType: string
  applicationLevel: ApplicationLevel
  couponId?: string | null
  couponCode?: string | null
  discountAmount: string
  stackingGroup?: string | null
  priority: number
}

export interface GiftLineDTO {
  sourcePromotionId: string
  sourcePromotionVersionId: string
  sourcePromotionName: string
  productId: string
  variantId?: string | null
  inventoryItemId: string
  unitOfMeasureId: string
  quantity: string
  unitPrice: string
  rewardDiscountAmount: string
  netPrice: string
  stockAvailable: string
  fulfillable: boolean
  shortageReason?: string | null
}

export interface LineDiscountAllocationDTO {
  lineKey: string
  productId: string
  variantId?: string | null
  inventoryItemId?: string | null
  quantity: string
  authoritativeUnitPrice: string
  grossAmount: string
  productDiscount: string
  bundleDiscount: string
  orderDiscountAllocated: string
  couponDiscountAllocated: string
  totalDiscount: string
  taxableAmount: string
  taxAmount: string
  netLineTotal: string
  allocations: Array<{
    promotionId: string
    promotionVersionId: string
    couponId?: string | null
    amount: string
  }>
}

export type PromotionRejectionCode =
  | 'OUTSIDE_CHANNEL_SCOPE'
  | 'OUTSIDE_BRANCH_SCOPE'
  | 'OUTSIDE_CUSTOMER_SCOPE'
  | 'OUTSIDE_SCHEDULE'
  | 'CONDITION_NOT_MET'
  | 'MINIMUM_NOT_MET'
  | 'USAGE_LIMIT_REACHED'
  | 'STACKING_CONFLICT'
  | 'INSUFFICIENT_GIFT_STOCK'
  | 'COUPON_REQUIRED'

export interface RejectedPromotionDTO {
  promotionId: string
  promotionCode: string
  promotionName: string
  promotionVersionId: string
  rejectionCode: PromotionRejectionCode
  reason: string
}

export interface PromotionCalculationResponseDTO {
  calculationReference: string
  calculatedAt: string
  isSimulation: boolean
  currencyCode: string
  subtotal: string
  productDiscounts: string
  bundleDiscounts: string
  giftDiscounts: string
  couponDiscounts: string
  orderDiscounts: string
  shippingDiscounts: string
  totalDiscount: string
  taxableAmount: string
  taxTotal: string
  grandTotal: string
  appliedPromotions: AppliedPromotionBreakdownDTO[]
  appliedCoupons: Array<{
    couponId: string
    code: string
    promotionId: string
    promotionVersionId: string
    discountAmount: string
  }>
  rejectedCoupons: Array<{
    code: string
    reasonCode: string
    reason: string
  }>
  giftLines: GiftLineDTO[]
  lineAllocations: LineDiscountAllocationDTO[]
  promotionVersionReferences: Array<{
    promotionId: string
    promotionVersionId: string
    versionNumber: number
  }>
  rejectedPromotions: RejectedPromotionDTO[]
}

export type CouponValidationErrorCode =
  | 'COUPON_NOT_FOUND'
  | 'COUPON_DISABLED'
  | 'COUPON_EXPIRED'
  | 'PROMOTION_INACTIVE'
  | 'CUSTOMER_INELIGIBLE'
  | 'CHANNEL_INELIGIBLE'
  | 'BRANCH_INELIGIBLE'
  | 'MIN_ORDER_NOT_MET'
  | 'GLOBAL_LIMIT_REACHED'
  | 'CUSTOMER_LIMIT_REACHED'
  | 'ALREADY_REDEEMED'
  | 'RESERVED_BY_OTHER_CHECKOUT'
  | 'PROMOTION_CONDITIONS_FAILED'
  | 'RATE_LIMITED'

export interface CouponCampaignDTO {
  id: string
  companyId: string
  promotionId: string
  promotionCode?: string
  promotionName?: string
  name: string
  description?: string | null
  couponType: CouponType
  generationStrategy: CouponGenerationStrategy
  codePrefix?: string | null
  codeLength: number
  plannedQuantity: number
  globalUsageLimit?: number | null
  perCustomerLimit: number
  validFrom: string
  validTo: string
  status: string
  eligibleChannels: SalesChannel[]
  eligibleBranchIds: string[]
  eligibleCustomerGroupIds: string[]
  createdByEmployeeId: string
  approvedByEmployeeId?: string | null
  createdAt: string
  updatedAt: string
  stats?: {
    totalGenerated: number
    assignedCount: number
    redeemedCount: number
    availableCount: number
    disabledOrExpiredCount: number
  }
}

export interface CouponDTO {
  id: string
  companyId: string
  campaignId: string
  promotionId: string
  code: string
  normalizedCode: string
  couponType: CouponType
  status: CouponStatus
  maxUses: number
  usedCount: number
  reservedCount: number
  perCustomerLimit: number
  validFrom: string
  validTo: string
  assignedCustomerId?: string | null
  assignedCustomerName?: string | null
  allowReassignment: boolean
  disabledAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface CouponValidationResultDTO {
  valid: boolean
  couponId?: string
  code: string
  promotionId?: string
  promotionName?: string
  errorCode?: CouponValidationErrorCode
  reason?: string
  remainingUses?: number
}

export interface CouponReservationResultDTO {
  reservationId: string
  couponId: string
  code: string
  promotionId: string
  status: CouponReservationStatus
  expiresAt: string
  idempotencyKey: string
}

export interface CouponRedemptionResultDTO {
  redemptionId: string
  couponId: string
  code: string
  promotionId: string
  promotionVersionId: string
  discountAmount: string
  redeemedAt: string
  isIdempotentReplay?: boolean
}

export interface PromotionReturnEvaluationResultDTO {
  salesInvoiceId: string
  appliedPolicy: PromotionReturnPolicy
  originalPaidNetTotal: string
  previousRefundedTotal: string
  maxAllowedRefundAmount: string
  grossReturnValue: string
  promotionClawbackAmount: string
  giftDeductionAmount: string
  netRefundAmount: string
  requiredGiftReturns: Array<{
    salesInvoiceLineId: string
    inventoryItemId: string
    requiredQuantity: string
    giftUnitValue: string
    sourcePromotionId: string
  }>
  lineRefunds: Array<{
    salesInvoiceLineId: string
    originalUnitPrice: string
    originalAllocatedDiscount: string
    netRefundableLineAmount: string
    taxRefundAmount: string
  }>
  adjustments: Array<{
    promotionApplicationId: string
    promotionId: string
    clawbackAmount: string
    giftDeductionAmount: string
    explanation: string
  }>
}

export interface PromotionSettingsDTO {
  id: string
  companyId: string
  promotionsEnabled: boolean
  couponsEnabled: boolean
  defaultTimezone: string
  defaultPriority: number
  maxDiscountPercent: string
  maxDiscountAmount: string | null
  allowStacking: boolean
  defaultStackingPolicy: StackingPolicy
  allowDiscountOnDiscountedItems: boolean
  requireApproval: boolean
  allowSelfApproval: boolean
  approvalDiscountThreshold: string
  couponReservationTtlMinutes: number
  couponBruteForceMaxAttempts: number
  couponBruteForceWindowMinutes: number
  freeGiftsEnabled: boolean
  requireGiftStock: boolean
  allowGiftSubstitution: boolean
  defaultReturnPolicy: PromotionReturnPolicy
  defaultGiftReturnPolicy: PromotionReturnPolicy
  posUnavailableFallback: PosUnavailableFallback
  updatedByEmployeeId?: string | null
  updatedAt: string
}

export interface PromotionAuditLogDTO {
  id: string
  companyId: string
  actorEmployeeId?: string | null
  actorName?: string | null
  action: string
  entityType: string
  entityId: string
  previousValue?: unknown
  newValue?: unknown
  reason?: string | null
  ipAddress?: string | null
  userAgent?: string | null
  createdAt: string
}

export interface PromotionDashboardKpisDTO {
  totalPromotions: number
  activePromotions: number
  scheduledPromotions: number
  pausedPromotions: number
  expiredPromotions: number
  totalDiscountAmount: string
  totalCouponRedemptions: number
  promotionRevenue: string
  topPerformingPromotions: Array<{
    promotionId: string
    code: string
    name: string
    applicationsCount: number
    totalDiscount: string
    attributedRevenue: string
  }>
  channelPerformance: Array<{
    channel: string
    applicationsCount: number
    totalDiscount: string
    attributedRevenue: string
  }>
  branchPerformance: Array<{
    branchId: string
    branchName: string
    applicationsCount: number
    totalDiscount: string
    attributedRevenue: string
  }>
}

export type PromotionVersionDto = {
  id: string
  companyId: string
  promotionId: string
  versionNumber: number
  status: PromotionStatus | string
  approvalStatus: string
  isLocked: boolean
  allocationType: PromotionDiscountAllocationType | string
  discountCapAmount?: string | null
  minCartSubtotal?: string | null
  minCartQuantity?: string | null
  applyOncePerOrder: boolean
  notes?: string | null
  submittedByEmployeeId?: string | null
  submittedAt?: string | null
  approvedByEmployeeId?: string | null
  approvedAt?: string | null
  rejectedByEmployeeId?: string | null
  rejectedAt?: string | null
  rejectionReason?: string | null
  publishedByEmployeeId?: string | null
  publishedAt?: string | null
  createdAt: string
  [key: string]: unknown
}

export type PromotionDto = {
  id: string
  companyId: string
  code: string
  name: string
  description?: string | null
  promotionType: PromotionType
  status: PromotionStatus
  approvalStatus: string
  currentVersionNumber: number
  activeVersionId?: string | null
  priority: number
  stackingGroup?: string | null
  isStackable: boolean
  isExclusive: boolean
  validFrom: string
  validTo: string
  timezone: string
  currencyId?: number | null
  maxTotalUses?: number | null
  maxUsesPerCustomer?: number | null
  maxTotalDiscountBudget?: string | null
  currentTotalUses: number
  currentDiscountSpent: string
  returnPolicy: PromotionReturnPolicy
  createdByEmployeeId?: string | null
  createdAt: string
  updatedAt: string
  [key: string]: unknown
}

export type PromotionSettingsDto = {
  id: string
  companyId: string
  maxStackingDepth: number
  maxCombinedDiscountPercent: string
  allowManualDiscountWithPromo: boolean
  manualDiscountRequiresApproval: boolean
  maxManualDiscountPercent: string
  couponReservationTtlMinutes: number
  couponValidationRateLimitPerMin: number
  giftOutOfStockBehavior: GiftOutOfStockBehavior
  defaultReturnPolicy: PromotionReturnPolicy
  fallbackCalculationBehavior: FallbackCalculationBehavior
  requirePromotionApproval: boolean
  autoExpireEnabled: boolean
  updatedByEmployeeId?: string | null
  updatedAt: string
}

export type PromotionReportType =
  | 'PROMOTION_PERFORMANCE'
  | 'DISCOUNT_BY_BRANCH'
  | 'DISCOUNT_BY_CHANNEL'
  | 'COUPON_REDEMPTION'
  | 'PRODUCT_PROMOTION_PERFORMANCE'
  | 'GIFT_MOVEMENT'
  | 'EMPLOYEE_DISCOUNT'
  | 'PROMOTION_ROI'
  | 'EXPIRING_PROMOTIONS'
  | 'UNUSED_COUPONS'
