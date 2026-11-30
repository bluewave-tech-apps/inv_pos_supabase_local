/**
 * Executive Overview Service
 * Feature: 021-company-dashboard-api (T019)
 * @module modules/dashboard/services/dashboard-overview.service
 */

import {
  dashboardOverviewRepository,
  type OverviewActivityItem,
  type OverviewTrendPoint,
} from '../repositories/dashboard-overview.repository'
import type {
  AttentionAlertDTO,
  DashboardRequestContext,
  OverviewSummaryDTO,
} from '../types/dashboard.types'
import { dashboardCurrencyService } from './dashboard-currency.service'

export class DashboardOverviewService {
  async getSummary(ctx: DashboardRequestContext): Promise<OverviewSummaryDTO> {
    const [raw, baseCurrency] = await Promise.all([
      dashboardOverviewRepository.getKpis(ctx),
      dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId)),
    ])

    const canViewValuation = ctx.hasPermission('dashboard.inventory.valuation.view')
    const canViewCashVariance = ctx.hasPermission('dashboard.pos.cash_variance.view')

    return {
      products: raw.products,
      inventory: {
        total_on_hand: raw.inventory.total_on_hand,
        available_quantity: raw.inventory.available_quantity,
        reserved_quantity: raw.inventory.reserved_quantity,
        low_stock_count: raw.inventory.low_stock_count,
        out_of_stock_count: raw.inventory.out_of_stock_count,
        stock_valuation: canViewValuation ? raw.inventory.stock_valuation : null,
        currency_code: canViewValuation ? baseCurrency.currencyCode : null,
        currency_conversion_status: canViewValuation ? 'SINGLE_CURRENCY' : 'NOT_APPLICABLE',
        incoming_stock_quantity: raw.inventory.incoming_stock_quantity,
      },
      purchasing: raw.purchasing,
      pos: {
        open_terminals: raw.pos.open_terminals,
        active_register_sessions: raw.pos.active_register_sessions,
        active_employee_shifts: raw.pos.active_employee_shifts,
        sessions_awaiting_closure: raw.pos.sessions_awaiting_closure,
        cash_reconciliation_discrepancies: canViewCashVariance
          ? raw.pos.cash_reconciliation_discrepancies
          : null,
      },
      stock_count: raw.stock_count,
    }
  }

  async getAttentionAlerts(
    ctx: DashboardRequestContext,
  ): Promise<{ alerts: AttentionAlertDTO[]; total: number }> {
    const rawAlerts = await dashboardOverviewRepository.getAttentionAlerts(ctx, 200)

    // Filter out any alert pointing to a resource/metric the caller is NOT permitted to access
    const permitted = rawAlerts.filter((a) => ctx.hasPermission(a.required_permission))

    const filteredByStatus = ctx.requestedFilters.status
      ? permitted.filter((a) => a.severity === ctx.requestedFilters.status)
      : permitted

    const filteredBySearch = ctx.requestedFilters.search
      ? filteredByStatus.filter((a) => {
          const q = ctx.requestedFilters.search!.toLowerCase()
          return (
            a.title.toLowerCase().includes(q) ||
            a.description.toLowerCase().includes(q) ||
            a.alert_type.toLowerCase().includes(q)
          )
        })
      : filteredByStatus

    const total = filteredBySearch.length
    const offset = (ctx.requestedFilters.page - 1) * ctx.requestedFilters.pageSize
    const paged = filteredBySearch.slice(offset, offset + ctx.requestedFilters.pageSize)

    return { alerts: paged, total }
  }

  async getRecentActivity(
    ctx: DashboardRequestContext,
  ): Promise<{ items: OverviewActivityItem[]; total: number }> {
    const offset = (ctx.requestedFilters.page - 1) * ctx.requestedFilters.pageSize
    const res = await dashboardOverviewRepository.getRecentActivity(
      ctx,
      ctx.requestedFilters.pageSize,
      offset,
    )

    const domainPermMap: Record<string, Parameters<DashboardRequestContext['hasPermission']>[0]> = {
      inventory: 'dashboard.inventory.view',
      purchasing: 'dashboard.purchasing.view',
      pos: 'dashboard.pos.view',
      stock_count: 'dashboard.stock_count.view',
      transfers: 'dashboard.transfers.view',
    }

    const filtered = res.items.filter((item) => {
      const reqPerm = domainPermMap[item.domain]
      return reqPerm ? ctx.hasPermission(reqPerm) : true
    })

    return { items: filtered, total: res.total }
  }

  async getTrends(
    ctx: DashboardRequestContext,
  ): Promise<{
    period: { date_from: string; date_to: string }
    currency_code: string | null
    series: OverviewTrendPoint[]
  }> {
    const today = new Date().toISOString().slice(0, 10)
    const defaultFrom = new Date(Date.now() - 13 * 86_400_000).toISOString().slice(0, 10)
    const dateFrom = ctx.requestedFilters.dateFrom ?? defaultFrom
    const dateTo = ctx.requestedFilters.dateTo ?? today

    const includeFinancials = ctx.hasPermission('dashboard.analytics.financial.view')
    const [baseCurrency, series] = await Promise.all([
      dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId)),
      dashboardOverviewRepository.getTrends(ctx, dateFrom, dateTo, includeFinancials),
    ])

    return {
      period: { date_from: dateFrom, date_to: dateTo },
      currency_code: includeFinancials ? baseCurrency.currencyCode : null,
      series: series.map((pt) => ({
        ...pt,
        currency_code: includeFinancials ? baseCurrency.currencyCode : null,
      })),
    }
  }
}

export const dashboardOverviewService = new DashboardOverviewService()
