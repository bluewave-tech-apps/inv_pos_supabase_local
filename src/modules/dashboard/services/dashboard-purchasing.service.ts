/**
 * Purchasing Dashboard Service (Strictly Read-Only)
 * Feature: 021-company-dashboard-api (T061)
 * @module modules/dashboard/services/dashboard-purchasing.service
 */

import { dashboardPurchasingRepository } from '../repositories/dashboard-purchasing.repository'
import type { DashboardRequestContext } from '../types/dashboard.types'
import { dashboardCurrencyService } from './dashboard-currency.service'

export class DashboardPurchasingService {
  async getSummary(ctx: DashboardRequestContext) {
    const canViewTotals = ctx.hasPermission('dashboard.purchasing.orders.view')
    const raw = await dashboardPurchasingRepository.getSummary(ctx)

    let committedFinancials: {
      total_committed_amount: string | null
      currency_code: string | null
      currency_conversion_status: string
      by_currency?: unknown[]
    } = {
      total_committed_amount: null,
      currency_code: null,
      currency_conversion_status: 'NOT_APPLICABLE',
    }

    if (canViewTotals) {
      const agg = await dashboardCurrencyService.aggregateToBaseCurrency(
        BigInt(ctx.auth.companyId),
        raw.committedEntries.map((e) => ({
          currencyId: e.currency_id,
          currencyCode: e.currency_code,
          amount: e.grand_total,
          exchangeRateHint: e.exchange_rate,
          effectiveDate: e.order_date,
        })),
      )
      committedFinancials = {
        total_committed_amount: agg.totalConvertedAmount,
        currency_code: agg.baseCurrencyCode,
        currency_conversion_status: agg.status,
        by_currency: agg.byCurrency,
      }
    }

    return {
      read_only: true,
      ...raw.counts,
      ...committedFinancials,
    }
  }

  async listOrders(
    ctx: DashboardRequestContext,
    mode: 'ALL' | 'PENDING_APPROVAL' | 'AWAITING_DELIVERY' | 'PARTIALLY_RECEIVED' | 'OVERDUE',
  ) {
    const canViewTotals = ctx.hasPermission('dashboard.purchasing.orders.view')
    const res = await dashboardPurchasingRepository.listOrders(ctx, mode)
    return {
      total: res.total,
      items: res.items.map((item) => ({
        ...item,
        grand_total: canViewTotals ? item.grand_total : null,
      })),
    }
  }

  async getSupplierPerformance(ctx: DashboardRequestContext) {
    const canViewPpv = ctx.hasPermission('dashboard.purchasing.price_variance.view')
    const res = await dashboardPurchasingRepository.getSupplierPerformance(ctx)
    return {
      total: res.total,
      items: res.items.map((item) => ({
        ...item,
        net_price_variance: canViewPpv ? item.net_price_variance : null,
      })),
    }
  }

  async getPriceVariances(ctx: DashboardRequestContext) {
    return dashboardPurchasingRepository.getPriceVariances(ctx)
  }

  async getLeadTimes(ctx: DashboardRequestContext) {
    return dashboardPurchasingRepository.getLeadTimes(ctx)
  }
}

export const dashboardPurchasingService = new DashboardPurchasingService()
