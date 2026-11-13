import { z } from 'zod'
import { validateVolumeTiers } from '../utils/promotion-math'

export const PromotionRewardTypeZod = z.enum([
  'PERCENTAGE',
  'FIXED_AMOUNT',
  'FIXED_UNIT_PRICE',
  'FREE_QUANTITY',
  'FREE_GIFT_ITEM',
  'BUY_X_GET_Y_FREE',
  'BUY_X_GET_PERCENT_OFF',
  'VOLUME_TIER',
])

export const PromotionRewardTargetTypeZod = z.enum([
  'ENTIRE_CART',
  'SPECIFIC_PRODUCTS',
  'SPECIFIC_CATEGORIES',
  'SPECIFIC_BRANDS',
  'CHEAPEST_ITEM',
  'MOST_EXPENSIVE_ITEM',
  'MATCHING_CONDITION_ITEMS',
])

export const VolumeTierItemSchema = z.object({
  minQuantity: z.coerce.number().positive(),
  maxQuantity: z.coerce.number().positive().optional().nullable(),
  discountPercent: z.coerce.number().min(0).max(100).optional().nullable(),
  discountAmount: z.coerce.number().min(0).optional().nullable(),
  fixedUnitPrice: z.coerce.number().min(0).optional().nullable(),
})

export const RewardInputSchema = z
  .object({
    rewardType: PromotionRewardTypeZod,
    targetType: PromotionRewardTargetTypeZod.default('ENTIRE_CART'),
    targetProductId: z.string().optional().nullable(),
    targetVariantId: z.string().optional().nullable(),
    targetCategoryId: z.string().optional().nullable(),
    targetBrandId: z.string().optional().nullable(),
    discountPercent: z.coerce.number().min(0).max(100).optional().nullable(),
    discountAmount: z.coerce.number().min(0).optional().nullable(),
    fixedUnitPrice: z.coerce.number().min(0).optional().nullable(),
    maxDiscountCap: z.coerce.number().min(0).optional().nullable(),
    buyQuantity: z.coerce.number().positive().optional().nullable(),
    getQuantity: z.coerce.number().positive().optional().nullable(),
    giftProductId: z.string().optional().nullable(),
    giftVariantId: z.string().optional().nullable(),
    giftInventoryItemId: z.string().optional().nullable(),
    giftWarehouseId: z.string().optional().nullable(),
    giftQuantity: z.coerce.number().positive().optional().nullable(),
    tiers: z.array(VolumeTierItemSchema).optional().nullable(),
    sortOrder: z.number().int().default(0),
  })
  .superRefine((data, ctx) => {
    if (data.rewardType === 'VOLUME_TIER') {
      if (!data.tiers || data.tiers.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'VOLUME_TIER reward requires at least one tier',
          path: ['tiers'],
        })
        return
      }
      const normalizedTiers = data.tiers.map((t) => ({
        minQuantity: String(t.minQuantity),
        maxQuantity: t.maxQuantity != null ? String(t.maxQuantity) : null,
      }))
      const validation = validateVolumeTiers(normalizedTiers)
      if (!validation.isValid) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: validation.error ?? 'Invalid volume tiers',
          path: ['tiers'],
        })
      }
    }
    if (data.rewardType === 'PERCENTAGE' && data.discountPercent == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'PERCENTAGE reward requires discountPercent',
        path: ['discountPercent'],
      })
    }
    if (data.rewardType === 'FIXED_AMOUNT' && data.discountAmount == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'FIXED_AMOUNT reward requires discountAmount',
        path: ['discountAmount'],
      })
    }
    if (data.rewardType === 'FREE_GIFT_ITEM' && !data.giftInventoryItemId && !data.giftProductId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'FREE_GIFT_ITEM requires a gift product or inventory item',
        path: ['giftInventoryItemId'],
      })
    }
  })

export type RewardInput = z.infer<typeof RewardInputSchema>
