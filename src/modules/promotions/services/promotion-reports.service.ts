import Decimal from 'decimal.js'
import { prisma } from '@/lib/db/prisma'
import { authorizePromotionOperation } from './promotion-auth.service'
import { toPromoDecimal } from '../utils/promotion-math'

export type PromotionReportType =
  | 'PROMOTION_PERFORMANCE'
  | 'DISCOUNT_BY_BRANCH'
  | 'DISCOUNT_BY_CHANNEL'
  | 'COUPON_REDEMPTION'
  | 'PRODUCT_PROMOTION_PERFORMANCE'
  | 'GIFT_MOVEMENT'
  | 'EMPLOYEE_DISCOUNT'
  | 'PROMOTION_ROI'
  | 'EXPIRING_PROMOTIONS'
  | 'UNUSED_COUPONS'

export interface PromotionReportFilter {
  companyId: string
  reportType: PromotionReportType
  fromDate?: string
  toDate?: string
  branchId?: string
  promotionId?: string
  actorEmployeeId?: string | null
}

function buildDateRange(fromDate?: string, toDate?: string) {
  if (!fromDate && !toDate) return undefined
  return {
    ...(fromDate ? { gte: new Date(fromDate) } : {}),
    ...(toDate ? { lte: new Date(toDate) } : {}),
  }
}

export class PromotionReportsService {
  async getDashboardKpis(params: { companyId: string; actorEmployeeId?: string | null }) {
    await authorizePromotionOperation({
      permission: 'promotions.report.view',
      employeeId: params.actorEmployeeId ?? null,
    })

    const cid = BigInt(params.companyId)
    const now = new Date()
    const sevenDaysAhead = new Date(now.getTime() + 7 * 86_400_000)

    const [
      activePromotionsCount,
      pendingApprovalsCount,
      expiringSoonCount,
      applications,
      redemptionsCount,
      activeCouponsCount,
    ] = await Promise.all([
      prisma.promotion.count({ where: { companyId: cid, status: 'ACTIVE', deletedAt: null } }),
      prisma.promotionVersion.count({
        where: { companyId: cid, approvalStatus: 'PENDING' },
      }),
      prisma.promotion.count({
        where: {
          companyId: cid,
          status: 'ACTIVE',
          deletedAt: null,
          validTo: { gte: now, lte: sevenDaysAhead },
        },
      }),
      prisma.promotionApplication.findMany({
        where: { companyId: cid },
        select: { discountAmount: true, giftValueAmount: true, finalNetTotal: true, channel: true },
        take: 1000,
      }),
      prisma.couponRedemption.count({ where: { companyId: cid } }),
      prisma.coupon.count({
        where: { companyId: cid, status: { in: ['CREATED', 'ASSIGNED', 'PARTIALLY_REDEEMED'] } },
      }),
    ])

    let totalDiscountGranted = new Decimal(0)
    let totalAttributedNetRevenue = new Decimal(0)
    let totalGiftValue = new Decimal(0)
    const channelTotals = new Map<string, Decimal>()

    for (const app of applications) {
      const disc = toPromoDecimal(app.discountAmount ?? 0)
      totalDiscountGranted = totalDiscountGranted.plus(disc)
      totalGiftValue = totalGiftValue.plus(toPromoDecimal(app.giftValueAmount ?? 0))
      totalAttributedNetRevenue = totalAttributedNetRevenue.plus(toPromoDecimal(app.finalNetTotal ?? 0))
      const prevCh = channelTotals.get(app.channel) ?? new Decimal(0)
      channelTotals.set(app.channel, prevCh.plus(disc))
    }

    return {
      activePromotionsCount,
      pendingApprovalsCount,
      expiringSoonCount,
      applicationsCount: applications.length,
      redemptionsCount,
      activeCouponsCount,
      totalDiscountGranted: totalDiscountGranted.toDecimalPlaces(2).toFixed(2),
      totalGiftValue: totalGiftValue.toDecimalPlaces(2).toFixed(2),
      totalAttributedNetRevenue: totalAttributedNetRevenue.toDecimalPlaces(2).toFixed(2),
      channelBreakdown: Array.from(channelTotals.entries()).map(([channel, amount]) => ({
        channel,
        discountAmount: amount.toDecimalPlaces(2).toFixed(2),
      })),
    }
  }

  async getPromotionPerformance(params: {
    companyId: string
    promotionId: string
    actorEmployeeId?: string | null
  }) {
    await authorizePromotionOperation({
      permission: 'promotions.report.view',
      employeeId: params.actorEmployeeId ?? null,
    })

    const cid = BigInt(params.companyId)
    const pid = BigInt(params.promotionId)
    const apps = await prisma.promotionApplication.findMany({
      where: { companyId: cid, promotionId: pid },
      orderBy: { appliedAt: 'desc' },
      take: 500,
    })

    let totalDiscount = new Decimal(0)
    let totalNetSales = new Decimal(0)
    for (const a of apps) {
      totalDiscount = totalDiscount.plus(toPromoDecimal(a.discountAmount ?? 0))
      totalNetSales = totalNetSales.plus(toPromoDecimal(a.finalNetTotal ?? 0))
    }

    const couponRedemptions = await prisma.couponRedemption.count({
      where: { companyId: cid, promotionId: pid },
    })

    return {
      promotionId: params.promotionId,
      applicationsCount: apps.length,
      couponRedemptionsCount: couponRedemptions,
      totalDiscountGranted: totalDiscount.toDecimalPlaces(4).toFixed(4),
      totalNetSalesAttributed: totalNetSales.toDecimalPlaces(4).toFixed(4),
      roiRatio: totalDiscount.gt(0)
        ? totalNetSales.div(totalDiscount).toDecimalPlaces(2).toFixed(2)
        : '0.00',
    }
  }

  async runReport(filter: PromotionReportFilter): Promise<{
    reportType: PromotionReportType
    columns: string[]
    rows: Array<Record<string, string | number | boolean | null>>
  }> {
    await authorizePromotionOperation({
      permission: 'promotions.report.view',
      branchId: filter.branchId ?? null,
      employeeId: filter.actorEmployeeId ?? null,
    })

    const cid = BigInt(filter.companyId)
    const dateRange = buildDateRange(filter.fromDate, filter.toDate)
    const appWhere: any = {
      companyId: cid,
      ...(filter.branchId ? { branchId: BigInt(filter.branchId) } : {}),
      ...(filter.promotionId ? { promotionId: BigInt(filter.promotionId) } : {}),
      ...(dateRange ? { appliedAt: dateRange } : {}),
    }

    switch (filter.reportType) {
      case 'PROMOTION_PERFORMANCE':
      case 'PROMOTION_ROI': {
        const apps = await prisma.promotionApplication.findMany({
          where: appWhere,
          include: { promotion: { select: { code: true, name: true, promotionType: true } } },
        })
        const grouped = new Map<
          string,
          { code: string; name: string; type: string; uses: number; discount: Decimal; netSales: Decimal }
        >()
        for (const a of apps) {
          const key = String(a.promotionId)
          const cur = grouped.get(key) ?? {
            code: a.promotion?.code ?? key,
            name: a.promotion?.name ?? 'Promotion',
            type: a.promotion?.promotionType ?? '',
            uses: 0,
            discount: new Decimal(0),
            netSales: new Decimal(0),
          }
          cur.uses += 1
          cur.discount = cur.discount.plus(toPromoDecimal(a.discountAmount ?? 0))
          cur.netSales = cur.netSales.plus(toPromoDecimal(a.finalNetTotal ?? 0))
          grouped.set(key, cur)
        }
        return {
          reportType: filter.reportType,
          columns: ['code', 'name', 'promotionType', 'applications', 'totalDiscount', 'netRevenue', 'roiMultiple'],
          rows: Array.from(grouped.values()).map((g) => ({
            code: g.code,
            name: g.name,
            promotionType: g.type,
            applications: g.uses,
            totalDiscount: g.discount.toFixed(2),
            netRevenue: g.netSales.toFixed(2),
            roiMultiple: g.discount.gt(0) ? g.netSales.div(g.discount).toFixed(2) : '0.00',
          })),
        }
      }

      case 'DISCOUNT_BY_BRANCH': {
        const apps = await prisma.promotionApplication.findMany({
          where: appWhere,
          include: { branch: { select: { branchCode: true, name: true } } },
        })
        const byBranch = new Map<string, { branchName: string; count: number; discount: Decimal }>()
        for (const a of apps) {
          const key = String(a.branchId)
          const cur = byBranch.get(key) ?? {
            branchName: a.branch?.name ?? `Branch #${key}`,
            count: 0,
            discount: new Decimal(0),
          }
          cur.count += 1
          cur.discount = cur.discount.plus(toPromoDecimal(a.discountAmount ?? 0))
          byBranch.set(key, cur)
        }
        return {
          reportType: filter.reportType,
          columns: ['branchId', 'branchName', 'applications', 'totalDiscount'],
          rows: Array.from(byBranch.entries()).map(([branchId, v]) => ({
            branchId,
            branchName: v.branchName,
            applications: v.count,
            totalDiscount: v.discount.toFixed(2),
          })),
        }
      }

      case 'DISCOUNT_BY_CHANNEL': {
        const apps = await prisma.promotionApplication.findMany({ where: appWhere })
        const byChannel = new Map<string, { count: number; discount: Decimal; netSales: Decimal }>()
        for (const a of apps) {
          const ch = String(a.channel)
          const cur = byChannel.get(ch) ?? { count: 0, discount: new Decimal(0), netSales: new Decimal(0) }
          cur.count += 1
          cur.discount = cur.discount.plus(toPromoDecimal(a.discountAmount ?? 0))
          cur.netSales = cur.netSales.plus(toPromoDecimal(a.finalNetTotal ?? 0))
          byChannel.set(ch, cur)
        }
        return {
          reportType: filter.reportType,
          columns: ['channel', 'applications', 'totalDiscount', 'netRevenue'],
          rows: Array.from(byChannel.entries()).map(([channel, v]) => ({
            channel,
            applications: v.count,
            totalDiscount: v.discount.toFixed(2),
            netRevenue: v.netSales.toFixed(2),
          })),
        }
      }

      case 'COUPON_REDEMPTION': {
        const redemptions = await prisma.couponRedemption.findMany({
          where: {
            companyId: cid,
            ...(dateRange ? { redeemedAt: dateRange } : {}),
          },
          include: {
            coupon: { select: { codeNormalized: true } },
            promotion: { select: { code: true, name: true } },
          },
          orderBy: { redeemedAt: 'desc' },
          take: 500,
        })
        return {
          reportType: filter.reportType,
          columns: ['couponCode', 'promotionCode', 'channel', 'discountAmount', 'redeemedAt'],
          rows: redemptions.map((r) => ({
            couponCode: r.coupon?.codeNormalized ?? String(r.couponId),
            promotionCode: r.promotion?.code ?? String(r.promotionId),
            channel: r.channel,
            discountAmount: toPromoDecimal(r.discountAmount).toFixed(2),
            redeemedAt: r.redeemedAt.toISOString(),
          })),
        }
      }

      case 'PRODUCT_PROMOTION_PERFORMANCE': {
        const lines = await prisma.promotionApplicationLine.findMany({
          where: {
            promotionApplication: appWhere,
            isGiftLine: false,
          },
          take: 1000,
        })
        const byItem = new Map<string, { qty: Decimal; discount: Decimal }>()
        for (const l of lines) {
          const key = String(l.inventoryItemId)
          const cur = byItem.get(key) ?? { qty: new Decimal(0), discount: new Decimal(0) }
          cur.qty = cur.qty.plus(toPromoDecimal(l.quantity))
          cur.discount = cur.discount.plus(toPromoDecimal(l.discountAllocated))
          byItem.set(key, cur)
        }
        return {
          reportType: filter.reportType,
          columns: ['inventoryItemId', 'discountedQuantity', 'totalAllocatedDiscount'],
          rows: Array.from(byItem.entries()).map(([inventoryItemId, v]) => ({
            inventoryItemId,
            discountedQuantity: v.qty.toFixed(4),
            totalAllocatedDiscount: v.discount.toFixed(2),
          })),
        }
      }

      case 'GIFT_MOVEMENT': {
        const giftLines = await prisma.promotionApplicationLine.findMany({
          where: {
            promotionApplication: appWhere,
            isGiftLine: true,
          },
          include: {
            promotionApplication: { select: { appliedAt: true, promotionId: true, channel: true } },
          },
          take: 500,
        })
        return {
          reportType: filter.reportType,
          columns: ['promotionId', 'inventoryItemId', 'giftQuantity', 'channel', 'appliedAt'],
          rows: giftLines.map((g) => ({
            promotionId: String(g.promotionApplication?.promotionId ?? ''),
            inventoryItemId: String(g.inventoryItemId),
            giftQuantity: toPromoDecimal(g.quantity).toFixed(4),
            channel: g.promotionApplication?.channel ?? '',
            appliedAt: g.promotionApplication?.appliedAt?.toISOString() ?? '',
          })),
        }
      }

      case 'EMPLOYEE_DISCOUNT': {
        const apps = await prisma.promotionApplication.findMany({
          where: { ...appWhere, isManualOverride: true },
          include: {
            cashierEmployee: { select: { firstName: true, lastName: true } },
            approvedByEmployee: { select: { firstName: true, lastName: true } },
          },
          take: 500,
        })
        return {
          reportType: filter.reportType,
          columns: ['cashier', 'approver', 'discountAmount', 'reason', 'appliedAt'],
          rows: apps.map((a) => ({
            cashier: a.cashierEmployee
              ? `${a.cashierEmployee.firstName} ${a.cashierEmployee.lastName}`.trim()
              : String(a.cashierEmployeeId ?? ''),
            approver: a.approvedByEmployee
              ? `${a.approvedByEmployee.firstName} ${a.approvedByEmployee.lastName}`.trim()
              : String(a.approvedByEmployeeId ?? ''),
            discountAmount: toPromoDecimal(a.discountAmount).toFixed(2),
            reason: a.manualOverrideReason ?? '',
            appliedAt: a.appliedAt.toISOString(),
          })),
        }
      }

      case 'EXPIRING_PROMOTIONS': {
        const now = new Date()
        const in30Days = new Date(now.getTime() + 30 * 86_400_000)
        const promos = await prisma.promotion.findMany({
          where: {
            companyId: cid,
            status: 'ACTIVE',
            deletedAt: null,
            validTo: { gte: now, lte: in30Days },
          },
          orderBy: { validTo: 'asc' },
        })
        return {
          reportType: filter.reportType,
          columns: ['code', 'name', 'promotionType', 'validTo'],
          rows: promos.map((p) => ({
            code: p.code,
            name: p.name,
            promotionType: p.promotionType,
            validTo: p.validTo.toISOString(),
          })),
        }
      }

      case 'UNUSED_COUPONS': {
        const coupons = await prisma.coupon.findMany({
          where: {
            companyId: cid,
            currentRedemptions: 0,
            status: { in: ['CREATED', 'ASSIGNED'] },
          },
          include: { campaign: { select: { name: true } } },
          take: 500,
        })
        return {
          reportType: filter.reportType,
          columns: ['codeNormalized', 'campaign', 'status', 'validTo'],
          rows: coupons.map((c) => ({
            codeNormalized: c.codeNormalized,
            campaign: c.campaign?.name ?? '',
            status: c.status,
            validTo: c.validTo.toISOString(),
          })),
        }
      }
    }
  }

  exportToCsv(report: { columns: string[]; rows: Array<Record<string, any>> }): string {
    const header = report.columns.join(',')
    const lines = report.rows.map((row) =>
      report.columns
        .map((col) => {
          const val = String(row[col] ?? '')
          return val.includes(',') || val.includes('"') || val.includes('\n')
            ? `"${val.replace(/"/g, '""')}"`
            : val
        })
        .join(',')
    )
    return [header, ...lines].join('\n')
  }
}

export const promotionReportsService = new PromotionReportsService()
