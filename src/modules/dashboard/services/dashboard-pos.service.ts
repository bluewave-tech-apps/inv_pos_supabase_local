/**
 * POS Operations Dashboard Service (Read-Only)
 * Feature: 021-company-dashboard-api (T081)
 * Reuses `calculateExpectedCash` and `calculateCashVariance` from `pos-math.ts`.
 * @module modules/dashboard/services/dashboard-pos.service
 */

import {
  calculateCashVariance,
  calculateExpectedCash,
} from '@/modules/pos/utils/pos-math'
import { dashboardPosRepository } from '../repositories/dashboard-pos.repository'
import { redactPosRegisterSessionFinancials } from '../security/field-redactor'
import type {
  DashboardRequestContext,
  PosRegisterSessionDTO,
} from '../types/dashboard.types'
import { dashboardCurrencyService } from './dashboard-currency.service'

export class DashboardPosService {
  async getSummary(ctx: DashboardRequestContext) {
    const canViewSales = ctx.hasPermission('dashboard.pos.sales.view')
    const canViewRefunds = ctx.hasPermission('dashboard.pos.refunds.view')
    const canViewCashVariance = ctx.hasPermission('dashboard.pos.cash_variance.view')

    const raw = await dashboardPosRepository.getSummary(ctx)

    let salesTotal: string | null = null
    let currencyCode: string | null = null
    let conversionStatus = 'NOT_APPLICABLE'

    if (canViewSales) {
      const agg = await dashboardCurrencyService.aggregateToBaseCurrency(
        BigInt(ctx.auth.companyId),
        raw.salesEntries.map((e) => ({
          currencyId: e.currency_id,
          currencyCode: e.currency_code,
          amount: e.grand_total,
          exchangeRateHint: e.exchange_rate,
          effectiveDate: e.invoice_date,
        })),
      )
      salesTotal = agg.totalConvertedAmount
      currencyCode = agg.baseCurrencyCode
      conversionStatus = agg.status
    }

    let refundTotal: string | null = null
    if (canViewRefunds) {
      if (raw.refundEntries.length === 0) {
        refundTotal = '0'
      } else {
        const refAgg = await dashboardCurrencyService.aggregateToBaseCurrency(
          BigInt(ctx.auth.companyId),
          raw.refundEntries.map((e) => ({
            currencyId: e.currency_id,
            currencyCode: e.currency_code,
            amount: e.total_amount,
            exchangeRateHint: e.exchange_rate,
            effectiveDate: e.created_at,
          })),
        )
        refundTotal = refAgg.totalConvertedAmount
      }
    }

    return {
      terminals: raw.terminals,
      register_sessions: {
        open_register_sessions: raw.register_sessions.open_register_sessions,
        awaiting_close_sessions: raw.register_sessions.awaiting_close_sessions,
        closed_register_sessions: raw.register_sessions.closed_register_sessions,
        discrepant_sessions: canViewCashVariance
          ? raw.register_sessions.discrepant_sessions
          : null,
        net_cash_variance: canViewCashVariance
          ? raw.register_sessions.net_cash_variance
          : null,
      },
      sales: {
        invoice_count: raw.sales_count,
        total_sales: salesTotal,
        currency_code: currencyCode,
        currency_conversion_status: conversionStatus,
      },
      refunds: {
        refund_count: raw.refund_count,
        total_refund_amount: refundTotal,
      },
    }
  }

  async getTerminals(ctx: DashboardRequestContext) {
    return dashboardPosRepository.getTerminals(ctx)
  }

  async listRegisterSessions(
    ctx: DashboardRequestContext,
    mode: 'ALL' | 'ACTIVE' | 'AWAITING_CLOSE' | 'CASH_VARIANCES',
  ): Promise<{ total: number; items: PosRegisterSessionDTO[] }> {
    const res = await dashboardPosRepository.listRegisterSessions(ctx, mode)

    const items: PosRegisterSessionDTO[] = res.rows.map((r) => {
      const expectedDec = calculateExpectedCash({
        openingFloat: r.opening_balance,
        cashSales: r.cash_sales_total,
        cashIn: r.cash_in_total,
        cashRefunds: r.cash_refunds_total,
        cashOut: r.cash_out_total,
        adjustments: r.adjustment_total,
      })

      const varianceDec =
        r.actual_cash !== null
          ? calculateCashVariance(r.actual_cash, expectedDec)
          : null

      const dto: PosRegisterSessionDTO = {
        register_session_id: r.register_session_id.toString(),
        cash_register_id: r.cash_register_id,
        register_code: r.register_code,
        terminal_id: r.terminal_id,
        branch_id: r.branch_id.toString(),
        register_session_status: r.register_session_status,
        opened_by_employee_id: r.opened_by_employee_id.toString(),
        opened_at: r.opened_at.toISOString(),
        closed_at: r.closed_at ? r.closed_at.toISOString() : null,
        opening_cash: r.opening_balance,
        cash_sales_total: r.cash_sales_total,
        cash_refunds_total: r.cash_refunds_total,
        cash_in_total: r.cash_in_total,
        cash_out_total: r.cash_out_total,
        adjustment_total: r.adjustment_total,
        expected_closing_cash: expectedDec.toFixed(4),
        actual_closing_cash: r.actual_cash,
        cash_variance: varianceDec ? varianceDec.toFixed(4) : null,
        currency_code: r.currency_code,
      }

      return redactPosRegisterSessionFinancials(dto, ctx.hasPermission)
    })

    return { total: res.total, items }
  }

  async getSalesSummary(ctx: DashboardRequestContext) {
    const raw = await dashboardPosRepository.getSalesSummary(ctx)
    const agg = await dashboardCurrencyService.aggregateToBaseCurrency(
      BigInt(ctx.auth.companyId),
      raw.entries.map((e) => ({
        currencyId: e.currency_id,
        currencyCode: e.currency_code,
        amount: e.grand_total,
        exchangeRateHint: e.exchange_rate,
        effectiveDate: e.invoice_date,
      })),
    )

    return {
      currency_code: agg.baseCurrencyCode,
      currency_conversion_status: agg.status,
      total_net_sales: agg.totalConvertedAmount,
      by_currency: agg.byCurrency,
      by_branch: raw.by_branch,
    }
  }

  async getPaymentSummary(ctx: DashboardRequestContext) {
    const base = await dashboardCurrencyService.getCompanyBaseCurrency(
      BigInt(ctx.auth.companyId),
    )
    const methods = await dashboardPosRepository.getPaymentSummary(ctx)
    return {
      currency_code: base.currencyCode,
      methods,
    }
  }

  async getRefunds(ctx: DashboardRequestContext) {
    return dashboardPosRepository.getRefunds(ctx)
  }
}

export const dashboardPosService = new DashboardPosService()
