/**
 * Price Lists & Versions Management Contract
 * Feature: 012-price-list-engine
 * @module specs/012-price-list-engine/contracts/price-lists.contract
 */

import { z } from 'zod';

export const PriceListTypeEnum = z.enum([
  'RETAIL',
  'WHOLESALE',
  'CUSTOMER',
  'CHANNEL',
  'PROMOTION',
  'BRANCH',
  'STORE',
]);

export const PriceListStatusEnum = z.enum([
  'ACTIVE',
  'INACTIVE',
  'ARCHIVED',
]);

export const VersionStatusEnum = z.enum([
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'PUBLISHED',
  'RETIRED',
]);

export const CreatePriceListRequestSchema = z.object({
  code: z.string().min(2).max(50).regex(/^[A-Z0-9_\-]+$/, 'Code must be alphanumeric with dashes/underscores'),
  name: z.string().min(2).max(150),
  description: z.string().optional().nullable(),
  type: PriceListTypeEnum,
  allowManualOverride: z.boolean().default(false),
  currencyId: z.string(),
  initialEffectiveFrom: z.string().datetime().optional(),
});

export const UpdatePriceListRequestSchema = z.object({
  name: z.string().min(2).max(150).optional(),
  description: z.string().optional().nullable(),
  allowManualOverride: z.boolean().optional(),
  status: PriceListStatusEnum.optional(),
});

export const CreateVersionRequestSchema = z.object({
  priceListId: z.string(),
  currencyId: z.string(),
  effectiveFrom: z.string().datetime(),
  taxInclusive: z.boolean().default(false),
  notes: z.string().optional().nullable(),
  cloneFromVersionId: z.string().optional().nullable(),
});

export const UpdateDraftVersionRequestSchema = z.object({
  currencyId: z.string().optional(),
  effectiveFrom: z.string().datetime().optional(),
  taxInclusive: z.boolean().optional(),
  notes: z.string().optional().nullable(),
});

export const SubmitVersionRequestSchema = z.object({
  versionId: z.string(),
  notes: z.string().min(3, 'Submission remarks are required'),
});

export const ApproveVersionRequestSchema = z.object({
  versionId: z.string(),
  approvalNotes: z.string().optional().nullable(),
});

export const RejectVersionRequestSchema = z.object({
  versionId: z.string(),
  rejectionReason: z.string().min(5, 'Rejection reason is required'),
});

export const PublishVersionRequestSchema = z.object({
  versionId: z.string(),
  forceOverrideWarnings: z.boolean().default(false),
});

