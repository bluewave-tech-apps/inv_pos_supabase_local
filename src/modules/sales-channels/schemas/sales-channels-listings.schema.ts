/**
 * Validation schemas: Channel Product/Variant Listings & Price List Assignments (Q1 Option A)
 * Synchronized 1:1 with specs/015-sales-channels-management/contracts/sales-channels-catalog-pricing.contract.ts
 */

import { z } from 'zod'

export const SalesChannelListingStatusSchema = z.enum([
  'DRAFT',
  'PUBLISHED',
  'UNPUBLISHED',
  'SUSPENDED',
])

export const CreateChannelListingContractSchema = z.object({
  channelId: z.string().uuid(),
  productId: z.string().min(1),
  productVariantId: z.string().min(1).optional().nullable(),
  externalProductId: z.string().trim().max(150).optional().nullable(),
  externalSku: z.string().trim().max(150).optional().nullable(),
  displayName: z.string().trim().max(255).optional().nullable(),
  descriptionOverride: z.string().max(4000).optional().nullable(),
  listingStatus: SalesChannelListingStatusSchema.default('DRAFT'),
})

export const UpdateChannelListingContractSchema = z.object({
  channelId: z.string().uuid(),
  listingId: z.string().uuid(),
  externalProductId: z.string().trim().max(150).optional().nullable(),
  externalSku: z.string().trim().max(150).optional().nullable(),
  displayName: z.string().trim().max(255).optional().nullable(),
  descriptionOverride: z.string().max(4000).optional().nullable(),
})

export const ListingStateTransitionContractSchema = z.object({
  channelId: z.string().uuid(),
  listingId: z.string().uuid(),
  reason: z.string().trim().max(500).optional(),
})

export const BulkListingActionContractSchema = z.object({
  channelId: z.string().uuid(),
  targetStatus: z.enum(['PUBLISHED', 'UNPUBLISHED', 'SUSPENDED']),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        productVariantId: z.string().min(1).optional().nullable(),
      })
    )
    .min(1)
    .max(500),
  reason: z.string().trim().max(500).optional(),
})

export const BulkListingResultContractSchema = z.object({
  totalRequested: z.number().int(),
  succeededCount: z.number().int(),
  failedCount: z.number().int(),
  results: z.array(
    z.object({
      productId: z.string(),
      productVariantId: z.string().nullable(),
      listingId: z.string().uuid().nullable(),
      success: z.boolean(),
      errorCode: z.string().nullable(),
      message: z.string().nullable(),
    })
  ),
})

export const ListChannelListingsQueryContractSchema = z.object({
  channelId: z.string().uuid(),
  search: z.string().trim().max(120).optional(),
  categoryId: z.string().optional(),
  brandId: z.string().optional(),
  listingStatus: SalesChannelListingStatusSchema.optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(25),
})

export const AssignChannelPriceListContractSchema = z
  .object({
    channelId: z.string().uuid(),
    priceListId: z.string().min(1),
    priority: z.number().int().min(1).max(10000).default(100),
    isDefault: z.boolean().default(false),
    effectiveFrom: z.string().datetime().optional().nullable(),
    effectiveTo: z.string().datetime().optional().nullable(),
    isActive: z.boolean().default(true),
  })
  .refine(
    (v) => {
      if (!v.effectiveFrom || !v.effectiveTo) return true
      return new Date(v.effectiveFrom).getTime() <= new Date(v.effectiveTo).getTime()
    },
    {
      message: 'effectiveFrom must be earlier than or equal to effectiveTo',
      path: ['effectiveFrom'],
    }
  )

export const UpdateChannelPriceListContractSchema = z
  .object({
    channelId: z.string().uuid(),
    assignmentId: z.string().min(1),
    priority: z.number().int().min(1).max(10000).optional(),
    isDefault: z.boolean().optional(),
    effectiveFrom: z.string().datetime().optional().nullable(),
    effectiveTo: z.string().datetime().optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (v) => {
      if (!v.effectiveFrom || !v.effectiveTo) return true
      return new Date(v.effectiveFrom).getTime() <= new Date(v.effectiveTo).getTime()
    },
    {
      message: 'effectiveFrom must be earlier than or equal to effectiveTo',
      path: ['effectiveFrom'],
    }
  )

export type CreateChannelListingInput = z.infer<typeof CreateChannelListingContractSchema>
export type UpdateChannelListingInput = z.infer<typeof UpdateChannelListingContractSchema>
export type ListingStateTransitionInput = z.infer<typeof ListingStateTransitionContractSchema>
export type BulkListingActionInput = z.infer<typeof BulkListingActionContractSchema>
export type ListChannelListingsQueryInput = z.infer<typeof ListChannelListingsQueryContractSchema>
export type AssignChannelPriceListInput = z.infer<typeof AssignChannelPriceListContractSchema>
export type UpdateChannelPriceListInput = z.infer<typeof UpdateChannelPriceListContractSchema>

