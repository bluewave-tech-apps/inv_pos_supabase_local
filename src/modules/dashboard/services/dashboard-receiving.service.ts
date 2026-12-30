/**
 * Receiving Dashboard Service (Strictly Read-Only)
 * Feature: 021-company-dashboard-api (T062)
 * @module modules/dashboard/services/dashboard-receiving.service
 */

import { calculateBaseQuantity } from '@/modules/purchasing/utils/purchasing-calculations'
import { dashboardReceivingRepository } from '../repositories/dashboard-receiving.repository'
import type { DashboardRequestContext } from '../types/dashboard.types'

export class DashboardReceivingService {
  async getSummary(ctx: DashboardRequestContext) {
    const canViewPpv = ctx.hasPermission('dashboard.purchasing.price_variance.view')
    const raw = await dashboardReceivingRepository.getSummary(ctx)
    return {
      read_only: true,
      ...raw,
      net_price_variance_amount: canViewPpv ? raw.net_price_variance_amount : null,
    }
  }

  async getPending(ctx: DashboardRequestContext) {
    return dashboardReceivingRepository.getPending(ctx)
  }

  async getHistory(ctx: DashboardRequestContext) {
    const canViewPpv = ctx.hasPermission('dashboard.purchasing.price_variance.view')
    const res = await dashboardReceivingRepository.listReceiptBreakdowns(ctx, false)
    return {
      total: res.total,
      items: res.items.map((item) => ({
        ...item,
        price_variance_amount: canViewPpv ? item.price_variance_amount : null,
      })),
    }
  }

  async getDiscrepancies(ctx: DashboardRequestContext) {
    const canViewPpv = ctx.hasPermission('dashboard.purchasing.price_variance.view')
    const res = await dashboardReceivingRepository.listReceiptBreakdowns(ctx, true)
    return {
      total: res.total,
      items: res.items.map((item) => ({
        ...item,
        price_variance_amount: canViewPpv ? item.price_variance_amount : null,
      })),
    }
  }

  async getInspection(ctx: DashboardRequestContext) {
    return dashboardReceivingRepository.getInspections(ctx)
  }

  async getSupplierVariance(ctx: DashboardRequestContext) {
    const canViewPpv = ctx.hasPermission('dashboard.purchasing.price_variance.view')
    const rows = await dashboardReceivingRepository.getSupplierVariance(ctx)
    return rows.map((row) => ({
      ...row,
      net_price_variance_amount: canViewPpv ? row.net_price_variance_amount : null,
    }))
  }

  computeConvertedBaseQuantity(receivedQuantity: string, conversionFactorSnapshot: string): string {
    return calculateBaseQuantity({ receivedQuantity, conversionFactorSnapshot })
  }
}

export const dashboardReceivingService = new DashboardReceivingService()
