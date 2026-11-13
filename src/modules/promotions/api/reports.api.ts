import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { serializeBigInts } from '../utils/api-response'

const ReportTypeEnum = z.enum([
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

export const getPromotionDashboardKpisServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().default('1') }))
  .handler(async ({ data }) => {
    const { promotionReportsService } = await import('../services/promotion-reports.service')
    return serializeBigInts(await promotionReportsService.getDashboardKpis(data))
  })

export const getPromotionReportServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().default('1'),
      reportType: ReportTypeEnum,
      fromDate: z.string().optional(),
      toDate: z.string().optional(),
      branchId: z.string().optional(),
      promotionId: z.string().optional(),
    })
  )
  .handler(async ({ data }) => {
    const { promotionReportsService } = await import('../services/promotion-reports.service')
    return serializeBigInts(await promotionReportsService.runReport(data))
  })

export const getPromotionPerformanceServerFn = createServerFn({ method: 'GET' })
  .validator(z.object({ companyId: z.string().default('1'), promotionId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { promotionReportsService } = await import('../services/promotion-reports.service')
    return serializeBigInts(await promotionReportsService.getPromotionPerformance(data))
  })

export const listPromotionAuditLogsServerFn = createServerFn({ method: 'GET' })
  .validator(
    z.object({
      companyId: z.string().default('1'),
      promotionId: z.string().optional(),
      entityType: z.string().optional(),
      action: z.string().optional(),
      fromDate: z.string().optional(),
      toDate: z.string().optional(),
      limit: z.number().int().optional(),
      offset: z.number().int().optional(),
    })
  )
  .handler(async ({ data }) => {
    const { authorizePromotionOperation } = await import('../services/promotion-auth.service')
    const { promotionAuditService } = await import('../services/promotion-audit.service')
    await authorizePromotionOperation({ permission: 'promotions.audit.view' })
    return serializeBigInts(await promotionAuditService.listAuditLogs(data))
  })

