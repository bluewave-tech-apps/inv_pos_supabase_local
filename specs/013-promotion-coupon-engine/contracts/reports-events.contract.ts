/**
 * Reporting, Analytics Dashboard, Audit Logs & Outbox Domain Events Contracts
 * Feature: 013-promotion-coupon-engine
 * REST Endpoints: /api/promotion-reports/{performance,by-channel,by-branch,coupons,gifts,audit}
 */

import { z } from 'zod'
import { SalesChannelEnum } from './promotions.contract'

export const PromotionReportFilterSchema = z.object({
  companyId: z.string().min(1),
  reportType: z
    .enum([
      'PROMOTION_PERFORMANCE',
      'DISCOUNT_BY_BRANCH',
      'DISCOUNT_BY_CHANNEL',
      'COUPON_REDEMPTION',
      'PRODUCT_PROMOTION_PERFORMANCE',
      'GIFT_MOVEMENT',
      'EMPLOYEE_DISCOUNT',
      'PROMOTION_ROI',
      'EXPIRING_PROMOTIONS',
      'UNUSED_COUPONS',
    ])
    .optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  branchId: z.string().optional(),
  channel: SalesChannelEnum.optional(),
  promotionId: z.string().optional(),
  campaignId: z.string().optional(),
  search: z.string().optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().min(1).max(200).default(25),
})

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

/**
 * All 14 Outbox Domain Events staged in `event_outbox` inside ACID transactions
 * and dispatched strictly post-commit.
 */
export type PromotionOutboxEventType =
  | 'promotion.created'
  | 'promotion.submitted'
  | 'promotion.approved'
  | 'promotion.rejected'
  | 'promotion.published'
  | 'promotion.paused'
  | 'promotion.expired'
  | 'coupon.generated'
  | 'coupon.assigned'
  | 'coupon.reserved'
  | 'coupon.redeemed'
  | 'coupon.released'
  | 'promotion.applied'
  | 'promotion.returned'

