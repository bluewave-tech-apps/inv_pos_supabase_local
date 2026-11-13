import { z } from 'zod'

export const PromotionTypeZod = z.enum([
  'PERCENTAGE_DISCOUNT',
  'FIXED_DISCOUNT',
  'BUY_X_GET_Y',
  'BUY_X_GET_DISCOUNT',
  'BUNDLE_DEAL',
  'SPEND_X_GET_DISCOUNT',
  'VOLUME_TIER_DISCOUNT',
  'FREE_GIFT',
  'COUPON_BASED',
])

export const PromotionStatusZod = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'SCHEDULED',
  'ACTIVE',
  'PAUSED',
  'EXPIRED',
  'ARCHIVED',
])

export const PromotionAllocationTypeZod = z.enum([
  'PER_LINE',
  'PROPORTIONAL_INVOICE',
  'HIGHEST_PRICE_ITEM',
  'LOWEST_PRICE_ITEM',
])

export const PromotionReturnPolicyZod = z.enum([
  'RETURN_ALL',
  'RECALCULATE_ELIGIBILITY',
  'KEEP_GIFT',
  'DEDUCT_GIFT_VALUE',
])

export const CreatePromotionInputSchema = z
  .object({
    companyId: z.string().min(1).default('1'),
    code: z
      .string()
      .trim()
      .min(2)
      .max(64)
      .regex(/^[A-Za-z0-9_-]+$/, 'Code may only contain alphanumeric characters, dashes, and underscores'),
    name: z.string().trim().min(2).max(200),
    description: z.string().max(2000).optional().nullable(),
    promotionType: PromotionTypeZod,
    priority: z.number().int().min(1).max(10000).default(100),
    stackingGroup: z.string().max(64).optional().nullable(),
    isStackable: z.boolean().default(false),
    isExclusive: z.boolean().default(false),
    validFrom: z.string().min(1),
    validTo: z.string().min(1),
    timezone: z.string().max(64).default('UTC'),
    currencyId: z.number().int().positive().optional().nullable(),
    maxTotalUses: z.number().int().positive().optional().nullable(),
    maxUsesPerCustomer: z.number().int().positive().optional().nullable(),
    maxTotalDiscountBudget: z.number().nonnegative().optional().nullable(),
    returnPolicy: PromotionReturnPolicyZod.default('RECALCULATE_ELIGIBILITY'),
    allocationType: PromotionAllocationTypeZod.default('PROPORTIONAL_INVOICE'),
    discountCapAmount: z.number().nonnegative().optional().nullable(),
    minCartSubtotal: z.number().nonnegative().optional().nullable(),
    minCartQuantity: z.number().nonnegative().optional().nullable(),
    applyOncePerOrder: z.boolean().default(false),
    actorEmployeeId: z.string().optional().nullable(),
  })
  .refine((d) => new Date(d.validTo).getTime() > new Date(d.validFrom).getTime(), {
    message: 'validTo must be after validFrom',
    path: ['validTo'],
  })

export const UpdatePromotionInputSchema = z.object({
  companyId: z.string().min(1).default('1'),
  promotionId: z.string().min(1),
  name: z.string().trim().min(2).max(200).optional(),
  description: z.string().max(2000).optional().nullable(),
  priority: z.number().int().min(1).max(10000).optional(),
  stackingGroup: z.string().max(64).optional().nullable(),
  isStackable: z.boolean().optional(),
  isExclusive: z.boolean().optional(),
  validFrom: z.string().optional(),
  validTo: z.string().optional(),
  maxTotalUses: z.number().int().positive().optional().nullable(),
  maxUsesPerCustomer: z.number().int().positive().optional().nullable(),
  maxTotalDiscountBudget: z.number().nonnegative().optional().nullable(),
  returnPolicy: PromotionReturnPolicyZod.optional(),
  allocationType: PromotionAllocationTypeZod.optional(),
  discountCapAmount: z.number().nonnegative().optional().nullable(),
  minCartSubtotal: z.number().nonnegative().optional().nullable(),
  minCartQuantity: z.number().nonnegative().optional().nullable(),
  applyOncePerOrder: z.boolean().optional(),
  actorEmployeeId: z.string().optional().nullable(),
})

export const ListPromotionsFilterSchema = z.object({
  companyId: z.string().min(1).default('1'),
  status: PromotionStatusZod.optional(),
  promotionType: PromotionTypeZod.optional(),
  search: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
})

export const PromotionVersionActionSchema = z.object({
  companyId: z.string().min(1).default('1'),
  promotionId: z.string().min(1),
  versionId: z.string().min(1),
  actorEmployeeId: z.string().optional().nullable(),
  reason: z.string().max(1000).optional().nullable(),
})

export const RejectPromotionVersionSchema = PromotionVersionActionSchema.extend({
  reason: z.string().trim().min(3, 'Rejection reason must be at least 3 characters').max(1000),
})

export const ClonePromotionInputSchema = z.object({
  companyId: z.string().min(1).default('1'),
  sourcePromotionId: z.string().min(1),
  newCode: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/),
  newName: z.string().trim().min(2).max(200),
  actorEmployeeId: z.string().optional().nullable(),
})

export const CreatePromotionVersionInputSchema = z.object({
  companyId: z.string().min(1).default('1'),
  promotionId: z.string().min(1),
  sourceVersionId: z.string().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  actorEmployeeId: z.string().optional().nullable(),
})

export type CreatePromotionInput = z.input<typeof CreatePromotionInputSchema>
export type UpdatePromotionInput = z.input<typeof UpdatePromotionInputSchema>
export type ListPromotionsFilter = z.input<typeof ListPromotionsFilterSchema>
