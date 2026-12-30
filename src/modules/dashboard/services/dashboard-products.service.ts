/**
 * Products Dashboard Service (Read-Only)
 * Feature: 021-company-dashboard-api (T048)
 * @module modules/dashboard/services/dashboard-products.service
 */

import { dashboardProductsRepository } from '../repositories/dashboard-products.repository'
import type { DashboardRequestContext } from '../types/dashboard.types'

export class DashboardProductsService {
  async getSummary(ctx: DashboardRequestContext) {
    return dashboardProductsRepository.getSummary(BigInt(ctx.auth.companyId))
  }

  async getStatuses(ctx: DashboardRequestContext) {
    return dashboardProductsRepository.getStatusBreakdown(ctx)
  }

  async getPendingApproval(ctx: DashboardRequestContext) {
    return dashboardProductsRepository.getPendingApproval(ctx)
  }

  async getCatalogHealth(ctx: DashboardRequestContext) {
    const res = await dashboardProductsRepository.getCatalogHealth(ctx)
    return res.summary
  }

  async getMissingData(ctx: DashboardRequestContext) {
    const res = await dashboardProductsRepository.getCatalogHealth(ctx)
    return {
      total: res.missing_total,
      items: res.missing_items,
    }
  }

  async getMovementRanking(
    ctx: DashboardRequestContext,
    mode: 'TOP_MOVING' | 'SLOW_MOVING' | 'NON_MOVING',
    lookbackDays = 30,
  ) {
    const res = await dashboardProductsRepository.getMovementRanking(ctx, mode, lookbackDays)
    const canViewSales = ctx.hasPermission('dashboard.pos.sales.view')
    return {
      total: res.total,
      lookback_days: lookbackDays,
      items: res.items.map((item) => ({
        ...item,
        sales_revenue: canViewSales ? item.sales_revenue : null,
      })),
    }
  }

  async getProductDetail(ctx: DashboardRequestContext, productId: bigint) {
    const res = await dashboardProductsRepository.getProductDetail(ctx, productId)
    const canViewValuation = ctx.hasPermission('dashboard.inventory.valuation.view')
    return {
      ...res,
      stock_by_warehouse: res.stock_by_warehouse.map((s) => ({
        ...s,
        unit_cost: canViewValuation ? s.unit_cost : null,
      })),
    }
  }
}

export const dashboardProductsService = new DashboardProductsService()
