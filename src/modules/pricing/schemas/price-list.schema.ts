/**
 * Price Lists & Versions Zod Validation Schemas
 * Feature: 012-price-list-engine
 * @module modules/pricing/schemas/price-list.schema
 */

import { z } from 'zod'

export const PriceListTypeEnum = z.enum([
  'RETAIL',
  'WHOLESALE',
  'CUSTOMER',
  'CHANNEL',
  'PROMOTION',
  'BRANCH',
  'STORE',
])

export const PriceListStatusEnum = z.enum([
  'ACTIVE',
  'INACTIVE',
  'ARCHIVED',
])

export const VersionStatusEnum = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'PUBLISHED',
  'RETIRED',
])

export const CreatePriceListRequestSchema = z.object({
  companyId: z.string().min(1, 'Company ID is required'),
  code: z
    .string()
    .min(2, 'Code must have at least 2 characters')
    .max(50, 'Code cannot exceed 50 characters')
    .regex(/^[A-Z0-9_\-]+$/, 'Code must be alphanumeric uppercase with dashes or underscores'),
  name: z.string().min(2, 'Name must have at least 2 characters').max(150, 'Name cannot exceed 150 characters'),
  description: z.string().optional().nullable(),
  type: PriceListTypeEnum,
  allowManualOverride: z.boolean().default(false),
  currencyId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  initialEffectiveFrom: z.string().datetime().optional(),
})

export const UpdatePriceListRequestSchema = z.object({
  name: z.string().min(2).max(150).optional(),
  description: z.string().optional().nullable(),
  allowManualOverride: z.boolean().optional(),
  status: PriceListStatusEnum.optional(),
})

export const CreateVersionRequestSchema = z.object({
  priceListId: z.string().min(1, 'Price List ID is required'),
  currencyId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  effectiveFrom: z.string().datetime(),
  taxInclusive: z.boolean().default(false),
  notes: z.string().optional().nullable(),
  cloneFromVersionId: z.string().optional().nullable(),
})

export const UpdateDraftVersionRequestSchema = z.object({
  currencyId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]).optional(),
  effectiveFrom: z.string().datetime().optional(),
  taxInclusive: z.boolean().optional(),
  notes: z.string().optional().nullable(),
})

export const SubmitVersionRequestSchema = z.object({
  versionId: z.string().min(1, 'Version ID is required'),
  notes: z.string().min(3, 'Submission remarks are required (min 3 chars)'),
})

export const ApproveVersionRequestSchema = z.object({
  versionId: z.string().min(1, 'Version ID is required'),
  approvalNotes: z.string().optional().nullable(),
})

export const RejectVersionRequestSchema = z.object({
  versionId: z.string().min(1, 'Version ID is required'),
  rejectionReason: z.string().min(5, 'Rejection reason is required (min 5 chars)'),
})

export const PublishVersionRequestSchema = z.object({
  versionId: z.string().min(1, 'Version ID is required'),
  forceOverrideWarnings: z.boolean().default(false),
})

export type CreatePriceListInput = z.infer<typeof CreatePriceListRequestSchema>
export type UpdatePriceListInput = z.infer<typeof UpdatePriceListRequestSchema>
export type CreateVersionInput = z.infer<typeof CreateVersionRequestSchema>
export type UpdateDraftVersionInput = z.infer<typeof UpdateDraftVersionRequestSchema>
export type SubmitVersionInput = z.infer<typeof SubmitVersionRequestSchema>
export type ApproveVersionInput = z.infer<typeof ApproveVersionRequestSchema>
export type RejectVersionInput = z.infer<typeof RejectVersionRequestSchema>
export type PublishVersionInput = z.infer<typeof PublishVersionRequestSchema>
