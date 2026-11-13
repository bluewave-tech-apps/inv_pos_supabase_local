/**
 * Coupon Campaign & Atomic Lifecycle Contracts
 * Feature: 013-promotion-coupon-engine
 * REST Endpoints: /api/coupon-campaigns, /api/coupon-campaigns/:id/generate,
 *                 /api/coupons, /api/coupons/:id/{assign,disable}, /api/coupons/{validate,reserve,redeem,release}
 */

import { z } from 'zod'
import { SalesChannelEnum } from './promotions.contract'

export const CouponTypeEnum = z.enum([
  'PUBLIC_COUPON',
  'PRIVATE_COUPON',
  'UNIQUE_COUPON',
  'SINGLE_USE',
  'MULTI_USE',
  'FIRST_ORDER',
  'REFERRAL',
  'GIFT_COUPON',
  'EMPLOYEE_COUPON',
  'CAMPAIGN_COUPON',
])

export const CreateCouponCampaignSchema = z.object({
  companyId: z.string().min(1),
  promotionId: z.string().min(1),
  name: z.string().min(2).max(180),
  description: z.string().optional().nullable(),
  couponType: CouponTypeEnum,
  generationStrategy: z.enum(['MANUAL', 'AUTOMATIC', 'BULK_RANDOM', 'BULK_PATTERN']),
  codePrefix: z.string().max(20).optional().nullable(),
  codeLength: z.number().int().min(4).max(32).default(10),
  plannedQuantity: z.number().int().min(1).max(100000).default(1),
  globalUsageLimit: z.number().int().positive().optional().nullable(),
  perCustomerLimit: z.number().int().positive().default(1),
  validFrom: z.string().datetime(),
  validTo: z.string().datetime(),
  eligibleChannels: z.array(SalesChannelEnum).min(1),
  eligibleBranchIds: z.array(z.string()).default([]),
  eligibleCustomerGroupIds: z.array(z.string()).default([]),
  assignedCustomerIds: z.array(z.string()).default([]),
  manualCodes: z.array(z.string().min(3).max(64)).optional(),
})

export const GenerateCouponsSchema = z.object({
  campaignId: z.string().min(1),
  count: z.number().int().min(1).max(50000),
  codePrefix: z.string().max(20).optional().nullable(),
  codeLength: z.number().int().min(4).max(32).default(10),
  maxUsesPerCoupon: z.number().int().positive().default(1),
  customerIds: z.array(z.string()).optional(),
})

export const AssignCouponSchema = z.object({
  couponId: z.string().min(1),
  customerId: z.string().min(1),
  allowReassign: z.boolean().default(false),
})

export const CouponValidateRequestSchema = z.object({
  companyId: z.string().min(1),
  code: z.string().min(1).max(64),
  channel: SalesChannelEnum,
  branchId: z.string().min(1),
  customerId: z.string().optional().nullable(),
  orderSubtotal: z.string().optional(),
  actorKey: z.string().optional(), // For brute-force rate limiting
})

export const CouponReserveRequestSchema = z.object({
  companyId: z.string().min(1),
  code: z.string().min(1).max(64),
  channel: SalesChannelEnum,
  branchId: z.string().min(1),
  customerId: z.string().optional().nullable(),
  checkoutSessionKey: z.string().min(1).max(128),
  idempotencyKey: z.string().min(1).max(128),
  ttlMinutes: z.number().int().positive().optional(),
})

export const CouponRedeemRequestSchema = z.object({
  companyId: z.string().min(1),
  code: z.string().min(1).max(64),
  reservationId: z.string().uuid().optional().nullable(),
  channel: SalesChannelEnum,
  branchId: z.string().min(1),
  customerId: z.string().optional().nullable(),
  salesOrderId: z.string().optional().nullable(),
  salesInvoiceId: z.string().optional().nullable(),
  discountAmount: z.string(),
  idempotencyKey: z.string().min(1).max(128),
})

export const CouponReleaseRequestSchema = z.object({
  companyId: z.string().min(1),
  reservationId: z.string().uuid().optional(),
  checkoutSessionKey: z.string().optional(),
  reason: z.string().min(1).max(100),
})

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

