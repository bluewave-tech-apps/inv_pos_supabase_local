/**
 * Promotion Management, Versioning, Conditions, Rewards, Scope & Settings Contracts
 * Feature: 013-promotion-coupon-engine
 * REST Endpoints: /api/promotions, /api/promotions/:id, /api/promotions/:id/{submit,approve,reject,publish,pause,resume,archive,duplicate}
 */

import { z } from 'zod'

export const SalesChannelEnum = z.enum([
  'POS',
  'ONLINE',
  'MOBILE_APP',
  'INTERNAL_SALES',
  'PHONE_ORDER',
  'MARKETPLACE',
  'B2B',
  'SOCIAL_COMMERCE',
])

export const PromotionTypeEnum = z.enum([
  'PERCENTAGE_DISCOUNT',
  'FIXED_AMOUNT_DISCOUNT',
  'FIXED_PROMOTIONAL_PRICE',
  'BUY_X_GET_Y',
  'QUANTITY_VOLUME_DISCOUNT',
  'SPEND_X_GET_Y',
  'BUNDLE_COMBO',
  'FREE_SHIPPING',
  'DELIVERY_DISCOUNT',
  'PAYMENT_METHOD_DISCOUNT',
  'NEW_CUSTOMER_DISCOUNT',
  'FIRST_ORDER_DISCOUNT',
  'VIP_DISCOUNT',
  'CUSTOMER_GROUP_DISCOUNT',
  'EMPLOYEE_DISCOUNT',
  'HAPPY_HOUR',
  'SEASONAL_PROMOTION',
  'CASHBACK',
  'LOYALTY_POINTS_MULTIPLIER',
])

export const PromotionStatusEnum = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'SCHEDULED',
  'ACTIVE',
  'PAUSED',
  'EXPIRED',
  'REJECTED',
  'ARCHIVED',
])

export const ConditionGroupOperatorEnum = z.enum(['ALL', 'ANY', 'NONE'])

export const ConditionCategoryEnum = z.enum([
  'PRODUCT',
  'QUANTITY',
  'CART',
  'CUSTOMER',
  'CHANNEL',
  'ORGANIZATION',
  'DATETIME',
  'PAYMENT',
  'DELIVERY',
  'COUPON',
])

export const ConditionOperatorEnum = z.enum([
  'EQ',
  'NEQ',
  'GT',
  'GTE',
  'LT',
  'LTE',
  'BETWEEN',
  'IN',
  'NOT_IN',
  'CONTAINS',
  'IS_TRUE',
  'IS_FALSE',
])

export const ConditionLeafSchema = z.object({
  id: z.string().optional(),
  conditionCategory: ConditionCategoryEnum,
  fieldKey: z.string().min(1).max(60),
  operator: ConditionOperatorEnum,
  value: z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.array(z.union([z.string(), z.number()])),
    z.object({ min: z.union([z.string(), z.number()]), max: z.union([z.string(), z.number()]) }),
  ]),
  sortOrder: z.number().int().default(0),
})

export interface ConditionGroupNode {
  id?: string
  logicalOperator: z.infer<typeof ConditionGroupOperatorEnum>
  sortOrder: number
  conditions: z.infer<typeof ConditionLeafSchema>[]
  groups: ConditionGroupNode[]
}

export const ConditionGroupSchema: z.ZodType<ConditionGroupNode> = z.lazy(() =>
  z.object({
    id: z.string().optional(),
    logicalOperator: ConditionGroupOperatorEnum,
    sortOrder: z.number().int().default(0),
    conditions: z.array(ConditionLeafSchema).default([]),
    groups: z.array(ConditionGroupSchema).default([]),
  })
)

export const RewardSchema = z.object({
  id: z.string().optional(),
  rewardKind: z.enum([
    'PERCENTAGE',
    'FIXED_AMOUNT',
    'FIXED_UNIT_PRICE',
    'BUY_X_GET_Y',
    'VOLUME_TIER',
    'SPEND_THRESHOLD',
    'BUNDLE',
    'SHIPPING_DISCOUNT',
    'PAYMENT_DISCOUNT',
    'CASHBACK',
    'LOYALTY_MULTIPLIER',
  ]),
  applicationLevel: z.enum(['ITEM', 'QUANTITY', 'ORDER', 'SHIPPING', 'GIFT']),
  discountPercent: z.string().optional().nullable(), // Decimal string (>0, <=100)
  discountAmount: z.string().optional().nullable(),
  maxRewardAmount: z.string().optional().nullable(),
  minQuantity: z.string().optional().nullable(),
  maxQuantity: z.string().optional().nullable(),
  minSpendAmount: z.string().optional().nullable(),
  buyQuantity: z.string().optional().nullable(),
  getQuantity: z.string().optional().nullable(),
  rewardDiscountType: z.enum(['FREE', 'PERCENTAGE', 'FIXED_AMOUNT', 'FIXED_PRICE']).optional().nullable(),
  rewardDiscountValue: z.string().optional().nullable(),
  isRepeatable: z.boolean().default(false),
  maxRewardsPerOrder: z.number().int().positive().optional().nullable(),
  maxRewardsPerCustomer: z.number().int().positive().optional().nullable(),
  selectionPolicy: z.enum(['CHEAPEST', 'HIGHEST_PRICED', 'EXACT_MATCH']).optional().nullable(),
  sameProductOnly: z.boolean().default(false),
  includeAlreadyDiscounted: z.boolean().default(false),
  targetProductId: z.string().optional().nullable(),
  targetVariantId: z.string().optional().nullable(),
  targetCategoryId: z.string().optional().nullable(),
  targetBrandId: z.string().optional().nullable(),
  rewardProductId: z.string().optional().nullable(),
  rewardVariantId: z.string().optional().nullable(),
  rewardCategoryId: z.string().optional().nullable(),
  bundleComponents: z
    .array(
      z.object({
        productId: z.string().optional(),
        variantId: z.string().optional(),
        categoryId: z.string().optional(),
        minQuantity: z.string(),
        isOptional: z.boolean().default(false),
      })
    )
    .optional()
    .nullable(),
  sortOrder: z.number().int().default(0),
})

export const ScopeRuleSchema = z.object({
  ruleMode: z.enum(['ALL', 'INCLUDE', 'EXCLUDE']),
  targetType: z.enum([
    'COMPANY',
    'BRANCH',
    'STORE',
    'POS_TERMINAL',
    'WAREHOUSE',
    'CUSTOMER',
    'CUSTOMER_GROUP',
    'PRODUCT',
    'PRODUCT_VARIANT',
    'CATEGORY',
    'BRAND',
  ]),
  targetId: z.string().optional().nullable(),
})

export const StackingRuleSchema = z.object({
  stackingPolicy: z.enum([
    'EXCLUSIVE',
    'STACKABLE',
    'SAME_GROUP_EXCLUSIVE',
    'PRODUCT_LEVEL',
    'ORDER_LEVEL',
    'SHIPPING_LEVEL',
  ]),
  stackingGroup: z.string().max(60).optional().nullable(),
  tieBreaker: z
    .enum(['BEST_DISCOUNT', 'HIGHEST_PRIORITY', 'FIRST_ELIGIBLE', 'COMBINE_WHEN_ALLOWED'])
    .default('BEST_DISCOUNT'),
  maxPromotionsPerOrder: z.number().int().positive().optional().nullable(),
  maxPromotionsPerLine: z.number().int().positive().optional().nullable(),
  allowWithManualDiscount: z.boolean().default(false),
  allowGiftAdditionalDiscount: z.boolean().default(false),
})

export const CreatePromotionRequestSchema = z.object({
  companyId: z.string().min(1),
  code: z.string().min(2).max(60),
  name: z.string().min(2).max(180),
  description: z.string().optional().nullable(),
  internalNotes: z.string().optional().nullable(),
  promotionType: PromotionTypeEnum,
  priority: z.number().int().default(100),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  timezone: z.string().default('Africa/Cairo'),
  isAutomatic: z.boolean().default(true),
  requiresApproval: z.boolean().default(true),
  maxUsageTotal: z.number().int().positive().optional().nullable(),
  maxUsagePerCustomer: z.number().int().positive().optional().nullable(),
  maxDiscountAmount: z.string().optional().nullable(),
  currencyId: z.number().int().positive(),
  linkedPriceListId: z.string().optional().nullable(),
  linkedPriceListVersionId: z.string().optional().nullable(),
  channels: z.array(SalesChannelEnum).min(1),
  scopes: z.array(ScopeRuleSchema).default([{ ruleMode: 'ALL', targetType: 'COMPANY', targetId: null }]),
  exclusions: z
    .array(
      z.object({
        productId: z.string().optional().nullable(),
        productVariantId: z.string().optional().nullable(),
        categoryId: z.string().optional().nullable(),
        brandId: z.string().optional().nullable(),
      })
    )
    .default([]),
  conditionTree: ConditionGroupSchema.optional(),
  rewards: z.array(RewardSchema).min(1),
  stackingRule: StackingRuleSchema.default({
    stackingPolicy: 'STACKABLE',
    tieBreaker: 'BEST_DISCOUNT',
    allowWithManualDiscount: false,
    allowGiftAdditionalDiscount: false,
  }),
  schedules: z
    .array(
      z.object({
        daysOfWeek: z.array(z.number().int().min(0).max(6)),
        startTimeLocal: z.string().optional().nullable(),
        endTimeLocal: z.string().optional().nullable(),
        holidayTag: z.string().optional().nullable(),
      })
    )
    .default([]),
})

export type CreatePromotionRequest = z.infer<typeof CreatePromotionRequestSchema>

export const LifecycleDecisionSchema = z.object({
  promotionId: z.string().min(1),
  versionId: z.string().min(1),
  reason: z.string().optional().nullable(),
})

export const PromotionSettingsSchema = z.object({
  companyId: z.string().min(1),
  promotionsEnabled: z.boolean(),
  couponsEnabled: z.boolean(),
  defaultTimezone: z.string(),
  defaultPriority: z.number().int(),
  maxDiscountPercent: z.string(),
  maxDiscountAmount: z.string().nullable(),
  allowStacking: z.boolean(),
  defaultStackingPolicy: StackingRuleSchema.shape.stackingPolicy,
  allowDiscountOnDiscountedItems: z.boolean(),
  requireApproval: z.boolean(),
  allowSelfApproval: z.boolean(),
  approvalDiscountThreshold: z.string(),
  couponReservationTtlMinutes: z.number().int().positive(),
  couponBruteForceMaxAttempts: z.number().int().positive(),
  couponBruteForceWindowMinutes: z.number().int().positive(),
  freeGiftsEnabled: z.boolean(),
  requireGiftStock: z.boolean(),
  allowGiftSubstitution: z.boolean(),
  defaultReturnPolicy: z.enum(['RETURN_ALL', 'RECALCULATE_ELIGIBILITY', 'KEEP_GIFT', 'DEDUCT_GIFT_VALUE']),
  defaultGiftReturnPolicy: z.enum(['RETURN_ALL', 'RECALCULATE_ELIGIBILITY', 'KEEP_GIFT', 'DEDUCT_GIFT_VALUE']),
  posUnavailableFallback: z.enum(['ALLOW_SALE_WITHOUT_PROMOS', 'BLOCK_PROMO_CHECKOUT']),
})

