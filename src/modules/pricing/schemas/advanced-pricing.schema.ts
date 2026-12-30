/**
 * Zod Validation Schemas for Feature 022:
 * Default Sales Channels, Price Override Policies, Customer Pricing Rules,
 * Minimum Selling Prices, Price Audit Filters & Unified Sales Settings.
 * Synchronized strictly with PostgreSQL DECIMAL / CHECK constraints.
 */

import { z } from 'zod'

const decimalStringSchema = (label: string) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => /^-?\d+(\.\d{1,4})?$/.test(v), {
      message: `${label} must be a valid decimal with up to 4 decimal places`,
    })

const nonNegativeDecimalSchema = (label: string) =>
  decimalStringSchema(label).refine((v) => Number(v) >= 0, {
    message: `${label} must be greater than or equal to 0`,
  })

const positiveDecimalSchema = (label: string) =>
  decimalStringSchema(label).refine((v) => Number(v) > 0, {
    message: `${label} must be strictly greater than 0`,
  })

const percentDecimalSchema = (label: string) =>
  decimalStringSchema(label).refine((v) => Number(v) >= 0 && Number(v) <= 100, {
    message: `${label} must be between 0 and 100`,
  })

const uuidNullableSchema = z.string().uuid().nullable().optional()
const idStringNullableSchema = z.string().min(1).nullable().optional()

export const updateCompanyDefaultChannelSchema = z.object({
  salesChannelId: z.string().uuid().nullable(),
})

export const updateRoleSalesChannelsSchema = z.object({
  roleId: z.string().uuid(),
  defaultSalesChannelId: z.string().uuid().nullable().optional(),
  channelPriority: z.number().int().min(-32768).max(32767).optional(),
  allowedChannelIds: z.array(z.string().uuid()).optional(),
})

export const updateEmployeeSalesChannelsSchema = z.object({
  employeeId: z.string().min(1),
  defaultSalesChannelId: z.string().uuid().nullable().optional(),
  allowedChannelIds: z.array(z.string().uuid()).optional(),
  validFrom: z.string().datetime().optional(),
  validTo: z.string().datetime().nullable().optional(),
})

export const overridePolicyScopeTypeSchema = z.enum([
  'COMPANY',
  'SALES_CHANNEL',
  'ROLE',
  'USER',
  'PRODUCT_CATEGORY',
  'PRODUCT',
  'PRODUCT_VARIANT',
])

export const createPriceOverridePolicySchema = z
  .object({
    scopeType: overridePolicyScopeTypeSchema,
    salesChannelId: uuidNullableSchema,
    roleId: uuidNullableSchema,
    employeeId: idStringNullableSchema,
    categoryId: idStringNullableSchema,
    productId: idStringNullableSchema,
    productVariantId: idStringNullableSchema,
    maxDiscountPercent: percentDecimalSchema('Max discount percent'),
    maxAbsoluteReduction: nonNegativeDecimalSchema('Max absolute reduction').nullable().optional(),
    allowPriceIncrease: z.boolean().default(false),
    allowPriceDecrease: z.boolean().default(true),
    isHardCap: z.boolean().default(false),
    requireReason: z.boolean().default(true),
    requireApprovalAboveLimit: z.boolean().default(true),
    approvalPolicyId: uuidNullableSchema,
    validFrom: z.string().datetime().optional(),
    validTo: z.string().datetime().nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.validFrom && data.validTo && new Date(data.validTo) <= new Date(data.validFrom)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['validTo'],
        message: 'validTo must be after validFrom',
      })
    }
    if (data.scopeType === 'SALES_CHANNEL' && !data.salesChannelId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['salesChannelId'], message: 'salesChannelId is required for SALES_CHANNEL scope' })
    }
    if (data.scopeType === 'ROLE' && !data.roleId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['roleId'], message: 'roleId is required for ROLE scope' })
    }
    if (data.scopeType === 'USER' && !data.employeeId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['employeeId'], message: 'employeeId is required for USER scope' })
    }
    if (data.scopeType === 'PRODUCT_CATEGORY' && !data.categoryId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['categoryId'], message: 'categoryId is required for PRODUCT_CATEGORY scope' })
    }
    if (data.scopeType === 'PRODUCT' && !data.productId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['productId'], message: 'productId is required for PRODUCT scope' })
    }
    if (data.scopeType === 'PRODUCT_VARIANT' && !data.productVariantId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['productVariantId'], message: 'productVariantId is required for PRODUCT_VARIANT scope' })
    }
  })

export const updatePriceOverridePolicySchema = z.object({
  id: z.string().min(1),
  maxDiscountPercent: percentDecimalSchema('Max discount percent').optional(),
  maxAbsoluteReduction: nonNegativeDecimalSchema('Max absolute reduction').nullable().optional(),
  allowPriceIncrease: z.boolean().optional(),
  allowPriceDecrease: z.boolean().optional(),
  isHardCap: z.boolean().optional(),
  requireReason: z.boolean().optional(),
  requireApprovalAboveLimit: z.boolean().optional(),
  approvalPolicyId: uuidNullableSchema,
  validFrom: z.string().datetime().optional(),
  validTo: z.string().datetime().nullable().optional(),
  isActive: z.boolean().optional(),
})

export const customerPricingMethodSchema = z.enum([
  'FIXED_PRICE',
  'PERCENT_DISCOUNT',
  'FIXED_DISCOUNT',
])

export const createCustomerPricingRuleSchema = z
  .object({
    customerId: idStringNullableSchema,
    customerGroupId: idStringNullableSchema,
    priceListId: idStringNullableSchema,
    salesChannelId: uuidNullableSchema,
    productId: z.string().min(1),
    productVariantId: idStringNullableSchema,
    unitOfMeasureId: z.string().min(1),
    currencyId: z.coerce.number().int().positive(),
    pricingMethod: customerPricingMethodSchema.default('FIXED_PRICE'),
    fixedPrice: positiveDecimalSchema('Fixed price').nullable().optional(),
    discountPercent: percentDecimalSchema('Discount percent').nullable().optional(),
    discountAmount: nonNegativeDecimalSchema('Discount amount').nullable().optional(),
    minQuantity: positiveDecimalSchema('Minimum quantity').default('1.0000'),
    maxQuantity: positiveDecimalSchema('Maximum quantity').nullable().optional(),
    priority: z.coerce.number().int().min(0).max(10000).default(10),
    validFrom: z.string().datetime().optional(),
    validTo: z.string().datetime().nullable().optional(),
    isActive: z.boolean().default(true),
    notes: z.string().max(1000).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.customerId && !data.customerGroupId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customerId'],
        message: 'Either customerId or customerGroupId must be provided',
      })
    }
    if (data.pricingMethod === 'FIXED_PRICE' && !data.fixedPrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fixedPrice'],
        message: 'fixedPrice is required when pricingMethod is FIXED_PRICE',
      })
    }
    if (data.pricingMethod === 'PERCENT_DISCOUNT' && data.discountPercent == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountPercent'],
        message: 'discountPercent is required when pricingMethod is PERCENT_DISCOUNT',
      })
    }
    if (data.pricingMethod === 'FIXED_DISCOUNT' && data.discountAmount == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountAmount'],
        message: 'discountAmount is required when pricingMethod is FIXED_DISCOUNT',
      })
    }
    if (data.maxQuantity && Number(data.maxQuantity) < Number(data.minQuantity)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maxQuantity'],
        message: 'maxQuantity must be greater than or equal to minQuantity',
      })
    }
    if (data.validFrom && data.validTo && new Date(data.validTo) <= new Date(data.validFrom)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['validTo'],
        message: 'validTo must be after validFrom',
      })
    }
  })

export const updateCustomerPricingRuleSchema = z.object({
  id: z.string().min(1),
  salesChannelId: uuidNullableSchema,
  pricingMethod: customerPricingMethodSchema.optional(),
  fixedPrice: positiveDecimalSchema('Fixed price').nullable().optional(),
  discountPercent: percentDecimalSchema('Discount percent').nullable().optional(),
  discountAmount: nonNegativeDecimalSchema('Discount amount').nullable().optional(),
  minQuantity: positiveDecimalSchema('Minimum quantity').optional(),
  maxQuantity: positiveDecimalSchema('Maximum quantity').nullable().optional(),
  priority: z.coerce.number().int().min(0).max(10000).optional(),
  validFrom: z.string().datetime().optional(),
  validTo: z.string().datetime().nullable().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().max(1000).nullable().optional(),
})

export const upsertMinimumSellingPriceSchema = z
  .object({
    id: z.string().min(1).optional(),
    productId: z.string().min(1),
    productVariantId: idStringNullableSchema,
    salesChannelId: uuidNullableSchema,
    unitOfMeasureId: z.string().min(1),
    currencyId: z.coerce.number().int().positive(),
    minSellingPrice: nonNegativeDecimalSchema('Minimum selling price'),
    allowVariantOverride: z.boolean().default(true),
    requiresApprovalBelow: z.boolean().default(true),
    approvalPolicyId: uuidNullableSchema,
    effectiveFrom: z.string().datetime().optional(),
    effectiveTo: z.string().datetime().nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (
      data.effectiveFrom &&
      data.effectiveTo &&
      new Date(data.effectiveTo) <= new Date(data.effectiveFrom)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['effectiveTo'],
        message: 'effectiveTo must be after effectiveFrom',
      })
    }
  })

export const priceAuditEventTypeSchema = z.enum([
  'MANUAL_PRICE_INCREASE',
  'MANUAL_PRICE_DECREASE',
  'DISCOUNT_OVERRIDE',
  'MINIMUM_PRICE_VIOLATION',
  'APPROVAL_REQUESTED',
  'APPROVAL_GRANTED',
  'APPROVAL_REJECTED',
  'PRICE_RECALCULATION',
  'CUSTOMER_PRICING_APPLIED',
  'PROMOTION_APPLIED',
  'PROMOTION_REMOVED',
  'PRICING_RULE_CHANGED',
])

export const priceChangeAuditFilterSchema = z.object({
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  actorEmployeeId: z.string().optional(),
  roleId: z.string().uuid().optional(),
  productId: z.string().optional(),
  customerId: z.string().optional(),
  salesChannelId: z.string().uuid().optional(),
  salesOrderId: z.string().optional(),
  salesInvoiceId: z.string().optional(),
  eventType: priceAuditEventTypeSchema.optional(),
  approvalStatus: z.string().optional(),
  correlationId: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
})

export const updateAdvancedPricingSettingsSchema = z.object({
  variantFallbackToProduct: z.boolean().optional(),
  missingPriceBehavior: z.enum(['BLOCK_SALE', 'FALLBACK_TO_DEFAULT', 'ALLOW_MANUAL_PRICE']).optional(),
  customerGroupPricingEnabled: z.boolean().optional(),
  quantityTiersEnabled: z.boolean().optional(),
  requireCustomerChangeConfirmation: z.boolean().optional(),
  allowPriceOverride: z.boolean().optional(),
  requirePriceOverrideReason: z.boolean().optional(),
  allowZeroPrice: z.boolean().optional(),
  defaultPriceListId: idStringNullableSchema,
  customerPricingEnabled: z.boolean().optional(),
  customerPricingRequiresApproval: z.boolean().optional(),
  defaultRecalculationPolicy: z
    .enum(['AUTO_RECALCULATE', 'PROMPT_ON_OVERRIDE', 'MANUAL_ONLY'])
    .optional(),
  missingMinPriceBehavior: z.enum(['ALLOW', 'WARN', 'BLOCK']).optional(),
  minPricePromoInteraction: z
    .enum([
      'CAP_AT_MINIMUM',
      'BLOCK_REQUIRE_APPROVAL',
      'EXCLUDE_PROMO',
      'ALLOW_BELOW_MIN_WITH_PROMO',
    ])
    .optional(),
  freeItemMinPricePolicy: z
    .enum(['EXEMPT_APPROVED_PROMO', 'BLOCK_REQUIRE_APPROVAL'])
    .optional(),
  allowSelfApprovalOverride: z.boolean().optional(),
  allowSelfApprovalMinPrice: z.boolean().optional(),
  priceAuditRetentionDays: z.coerce.number().int().min(30).max(36500).optional(),
})
