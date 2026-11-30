/**
 * Stock Count Dashboard Service (Read-Only)
 * Feature: 021-company-dashboard-api (T102)
 * @module modules/dashboard/services/dashboard-stock-count.service
 */

import { toCountDecimal } from '@/modules/stock-count/utils/count-math'
import { dashboardStockCountRepository } from '../repositories/dashboard-stock-count.repository'
import type { DashboardRequestContext } from '../types/dashboard.types'

export class DashboardStockCountService {
  async getSummary(ctx: DashboardRequestContext) {
    const canViewValuation = ctx.hasPermission('dashboard.inventory.valuation.view')
    const raw = await dashboardStockCountRepository.getSummary(ctx)
    return {
      ...raw,
      approved_variance_value: canViewValuation ? raw.approved_variance_value : null,
      unapproved_variance_value: canViewValuation ? raw.unapproved_variance_value : null,
      unapproved_balances_excluded_from_official_stock: true,
    }
  }

  async listSessions(
    ctx: DashboardRequestContext,
    mode: 'ACTIVE' | 'PLANNED' | 'AWAITING_REVIEW' | 'AWAITING_APPROVAL',
  ) {
    return dashboardStockCountRepository.listSessions(ctx, mode)
  }

  async getVariances(ctx: DashboardRequestContext) {
    const canViewValuation = ctx.hasPermission('dashboard.inventory.valuation.view')
    const res = await dashboardStockCountRepository.getVariances(ctx)
    return {
      total: res.total,
      items: res.items.map((item) => ({
        ...item,
        unit_cost: canViewValuation ? item.unit_cost : null,
        variance_value: canViewValuation
          ? toCountDecimal(item.variance_value).toFixed(4)
          : null,
      })),
    }
  }

  async getRecounts(ctx: DashboardRequestContext) {
    return dashboardStockCountRepository.getRecounts(ctx)
  }

  async getSessionDetail(ctx: DashboardRequestContext, countId: string) {
    return dashboardStockCountRepository.getSessionDetail(ctx, countId)
  }
}

export const dashboardStockCountService = new DashboardStockCountService()
