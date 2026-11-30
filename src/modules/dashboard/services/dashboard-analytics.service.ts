/**
 * Company Operations Dashboard Analytics Service
 * Feature: 021-company-dashboard-api
 * @module modules/dashboard/services/dashboard-analytics
 */

import Decimal from 'decimal.js'
import {
  dashboardAnalyticsRepository,
  type AnalyticsGranularity,
} from '../repositories/dashboard-analytics.repository'
import { dashboardCurrencyService } from './dashboard-currency.service'
import type { DashboardRequestContext } from '../types/dashboard.types'

function resolveAnalyticsWindow(
  ctx: DashboardRequestContext,
  defaultDays = 30,
): { dateFrom: string; dateTo: string; periodDays: number } {
  const today = new Date()
  const defaultTo = today.toISOString().slice(0, 10)
  const fromDateObj = new Date(today)
  fromDateObj.setUTCDate(fromDateObj.getUTCDate() - (defaultDays - 1))
  const defaultFrom = fromDateObj.toISOString().slice(0, 10)

  const dateFrom = ctx.requestedFilters.dateFrom ?? defaultFrom
  const dateTo = ctx.requestedFilters.dateTo ?? defaultTo

  const startMs = Date.parse(`${dateFrom}T00:00:00Z`)
  const endMs = Date.parse(`${dateTo}T00:00:00Z`)
  const diffDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1)

  return { dateFrom, dateTo, periodDays: diffDays }
}

export function resolveRequestGranularity(request?: Request): AnalyticsGranularity {
  if (!request) return 'day'
  try {
    const g = new URL(request.url).searchParams.get('granularity')
    if (g === 'week' || g === 'month') return g
  } catch {
    // ignore malformed URL
  }
  return 'day'
}

export function resolveLookbackDays(request?: Request, fallback = 90): number {
  if (!request) return fallback
  try {
    const raw = new URL(request.url).searchParams.get('lookback_days')
    if (raw) {
      const parsed = Number.parseInt(raw, 10)
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 366) {
        return parsed
      }
    }
  } catch {
    // ignore malformed URL
  }
  return fallback
}

export class DashboardAnalyticsService {
  async getInventoryValuation(
    ctx: DashboardRequestContext,
    granularity: AnalyticsGranularity = 'day',
  ) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, 30)
    const base = await dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId))
    const rows = await dashboardAnalyticsRepository.getInventoryValuationSeries(
      ctx,
      dateFrom,
      dateTo,
      granularity,
    )

    const series = rows.map((r) => ({
      bucketDate: r.bucket_date,
      totalQuantity: new Decimal(r.total_quantity).toFixed(4),
      totalValuation: new Decimal(r.total_valuation).toFixed(base.decimalPlaces),
      itemCount: Number(r.item_count),
    }))

    const startVal = series.length > 0 ? new Decimal(series[0].totalValuation) : new Decimal(0)
    const endVal =
      series.length > 0 ? new Decimal(series[series.length - 1].totalValuation) : new Decimal(0)
    const changeAmount = endVal.minus(startVal)
    const changePercent = startVal.gt(0)
      ? changeAmount.div(startVal).times(100).toFixed(2)
      : null

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      granularity,
      currencyCode: base.currencyCode,
      currencyConversionStatus: 'SINGLE_CURRENCY' as const,
      summary: {
        startValuation: startVal.toFixed(base.decimalPlaces),
        endValuation: endVal.toFixed(base.decimalPlaces),
        changeAmount: changeAmount.toFixed(base.decimalPlaces),
        changePercent,
      },
      series,
    }
  }

  async getInventoryTurnover(ctx: DashboardRequestContext) {
    const { dateFrom, dateTo, periodDays } = resolveAnalyticsWindow(ctx, 30)
    const base = await dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId))
    const { cogsRows, valuation } = await dashboardAnalyticsRepository.getInventoryTurnoverInputs(
      ctx,
      dateFrom,
      dateTo,
    )

    const cogsAgg = await dashboardCurrencyService.aggregateToBaseCurrency(
      BigInt(ctx.auth.companyId),
      cogsRows.map((r) => ({
        currencyId: r.currency_id,
        currencyCode: r.currency_code,
        amount: r.cogs_amount,
        exchangeRateHint: r.exchange_rate,
        effectiveDate: dateTo,
      })),
    )

    const startVal = new Decimal(valuation.start_valuation)
    const endVal = new Decimal(valuation.end_valuation)
    const avgVal = startVal.plus(endVal).div(2)

    let turnoverRatio: string | null = null
    let annualizedTurnoverRatio: string | null = null
    let turnoverStatus: 'OK' | 'ZERO_AVERAGE_INVENTORY' | 'PARTIAL_UNCONVERTED' = 'OK'

    if (cogsAgg.status === 'PARTIAL_UNCONVERTED' || cogsAgg.totalConvertedAmount === null) {
      turnoverStatus = 'PARTIAL_UNCONVERTED'
    } else if (avgVal.lte(0)) {
      turnoverStatus = 'ZERO_AVERAGE_INVENTORY'
    } else {
      const ratio = new Decimal(cogsAgg.totalConvertedAmount).div(avgVal)
      turnoverRatio = ratio.toFixed(4)
      annualizedTurnoverRatio = ratio.times(new Decimal(365).div(periodDays)).toFixed(4)
    }

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo, periodDays },
      granularity: 'month' as const,
      currencyCode: base.currencyCode,
      currencyConversionStatus: cogsAgg.status,
      byCurrency: cogsAgg.byCurrency,
      cogsAmount: cogsAgg.totalConvertedAmount,
      startValuation: startVal.toFixed(base.decimalPlaces),
      endValuation: endVal.toFixed(base.decimalPlaces),
      averageInventoryValuation: avgVal.toFixed(base.decimalPlaces),
      turnoverRatio,
      annualizedTurnoverRatio,
      turnoverStatus,
    }
  }

  async getDaysOfInventory(ctx: DashboardRequestContext) {
    const { dateFrom, dateTo, periodDays } = resolveAnalyticsWindow(ctx, 30)
    const base = await dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId))
    const raw = await dashboardAnalyticsRepository.getDaysOfInventoryInputs(ctx, dateFrom, dateTo)

    const availableStock = new Decimal(raw.available_stock)
    const salesOut = new Decimal(raw.sales_outbound_qty)
    const ledgerOut = new Decimal(raw.ledger_outbound_qty)
    const outboundQty = salesOut.gt(0) ? salesOut : ledgerOut
    const avgDailyUsage = outboundQty.div(periodDays)

    let daysOfInventory: string | null = null
    let coverageStatus: 'OK' | 'NO_CONSUMPTION' = 'OK'

    if (avgDailyUsage.lte(0)) {
      coverageStatus = 'NO_CONSUMPTION'
    } else {
      daysOfInventory = availableStock.div(avgDailyUsage).toFixed(2)
    }

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo, periodDays },
      granularity: 'day' as const,
      currencyCode: base.currencyCode,
      currencyConversionStatus: 'NOT_APPLICABLE' as const,
      availableStock: availableStock.toFixed(4),
      totalOutboundUsage: outboundQty.toFixed(4),
      averageDailyOutboundUsage: avgDailyUsage.toFixed(4),
      daysOfInventory,
      coverageStatus,
    }
  }

  async getDeadStock(ctx: DashboardRequestContext, lookbackDays = 90) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, lookbackDays)
    const base = await dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId))
    const hasFinancial = ctx.hasPermission('dashboard.analytics.financial.view')
    const rows = await dashboardAnalyticsRepository.getDeadStockRows(ctx, lookbackDays)

    let totalQty = new Decimal(0)
    let totalValue = new Decimal(0)

    const items = rows.map((r) => {
      const qty = new Decimal(r.available_quantity)
      const val = new Decimal(r.dead_stock_value)
      totalQty = totalQty.plus(qty)
      totalValue = totalValue.plus(val)

      return {
        inventoryItemId: r.inventory_item_id,
        sku: r.sku,
        productName: r.product_name,
        warehouseId: r.warehouse_id,
        warehouseName: r.warehouse_name,
        availableQuantity: qty.toFixed(4),
        lastOutboundAt: r.last_outbound_at ? r.last_outbound_at.toISOString() : null,
        unitCost: hasFinancial ? new Decimal(r.unit_cost).toFixed(base.decimalPlaces) : null,
        deadStockValue: hasFinancial ? val.toFixed(base.decimalPlaces) : null,
      }
    })

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      lookbackDays,
      granularity: 'day' as const,
      currencyCode: base.currencyCode,
      currencyConversionStatus: hasFinancial
        ? ('SINGLE_CURRENCY' as const)
        : ('NOT_APPLICABLE' as const),
      financialRedacted: !hasFinancial,
      summary: {
        deadStockItemCount: items.length,
        totalDeadStockQuantity: totalQty.toFixed(4),
        totalDeadStockValue: hasFinancial ? totalValue.toFixed(base.decimalPlaces) : null,
      },
      items,
    }
  }

  async getStockAccuracy(ctx: DashboardRequestContext) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, 90)
    const base = await dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId))
    const hasFinancial = ctx.hasPermission('dashboard.analytics.financial.view')
    const raw = await dashboardAnalyticsRepository.getStockAccuracyData(ctx, dateFrom, dateTo)

    const totalLines = Number(raw.total_lines)
    const exactMatchLines = Number(raw.exact_match_lines)
    const accuracyPercent =
      totalLines > 0 ? new Decimal(exactMatchLines).div(totalLines).times(100).toFixed(2) : null

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      granularity: 'month' as const,
      currencyCode: base.currencyCode,
      currencyConversionStatus: hasFinancial
        ? ('SINGLE_CURRENCY' as const)
        : ('NOT_APPLICABLE' as const),
      financialRedacted: !hasFinancial,
      sessionCount: Number(raw.session_count),
      totalVarianceLines: totalLines,
      exactMatchLines,
      accuracyPercent,
      accuracyStatus: totalLines > 0 ? ('OK' as const) : ('NO_DATA' as const),
      totalVarianceValue: hasFinancial
        ? new Decimal(raw.total_variance_value).toFixed(base.decimalPlaces)
        : null,
      absVarianceValue: hasFinancial
        ? new Decimal(raw.abs_variance_value).toFixed(base.decimalPlaces)
        : null,
    }
  }

  async getSupplierReliability(ctx: DashboardRequestContext) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, 90)
    const base = await dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId))
    const rows = await dashboardAnalyticsRepository.getSupplierReliabilityRows(
      ctx,
      dateFrom,
      dateTo,
    )

    let totalTracked = 0
    let totalOnTime = 0
    let totalPos = 0
    let totalFullFill = 0
    let sumReceived = new Decimal(0)
    let sumAccepted = new Decimal(0)

    const suppliers = rows.map((r) => {
      const tracked = Number(r.tracked_expected_receipts)
      const onTime = Number(r.on_time_receipts)
      const poCount = Number(r.po_count)
      const fullFill = Number(r.full_fill_pos)
      const recv = new Decimal(r.received_base_qty)
      const acc = new Decimal(r.accepted_base_qty)

      totalTracked += tracked
      totalOnTime += onTime
      totalPos += poCount
      totalFullFill += fullFill
      sumReceived = sumReceived.plus(recv)
      sumAccepted = sumAccepted.plus(acc)

      return {
        supplierId: r.supplier_id,
        supplierCode: r.supplier_code,
        supplierName: r.supplier_name,
        receiptCount: Number(r.receipt_count),
        poCount,
        onTimeReceiptPercent:
          tracked > 0 ? new Decimal(onTime).div(tracked).times(100).toFixed(2) : null,
        fullFillPercent:
          poCount > 0 ? new Decimal(fullFill).div(poCount).times(100).toFixed(2) : null,
        acceptancePercent: recv.gt(0) ? acc.div(recv).times(100).toFixed(2) : null,
      }
    })

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      granularity: 'month' as const,
      currencyCode: base.currencyCode,
      currencyConversionStatus: 'NOT_APPLICABLE' as const,
      summary: {
        supplierCount: suppliers.length,
        onTimeReceiptPercent:
          totalTracked > 0 ? new Decimal(totalOnTime).div(totalTracked).times(100).toFixed(2) : null,
        fullFillPercent:
          totalPos > 0 ? new Decimal(totalFullFill).div(totalPos).times(100).toFixed(2) : null,
        acceptancePercent: sumReceived.gt(0)
          ? sumAccepted.div(sumReceived).times(100).toFixed(2)
          : null,
      },
      suppliers,
    }
  }

  async getReceivingLeadTime(ctx: DashboardRequestContext) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, 90)
    const base = await dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId))
    const { summary, bySupplier } = await dashboardAnalyticsRepository.getReceivingLeadTimeData(
      ctx,
      dateFrom,
      dateTo,
    )

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      granularity: 'month' as const,
      currencyCode: base.currencyCode,
      currencyConversionStatus: 'NOT_APPLICABLE' as const,
      receiptCount: Number(summary.receipt_count),
      avgLeadTimeDays: summary.avg_days !== null ? new Decimal(summary.avg_days).toFixed(2) : null,
      p50LeadTimeDays: summary.p50_days !== null ? new Decimal(summary.p50_days).toFixed(2) : null,
      p90LeadTimeDays: summary.p90_days !== null ? new Decimal(summary.p90_days).toFixed(2) : null,
      bySupplier: bySupplier.map((s) => ({
        supplierId: s.supplier_id,
        supplierName: s.supplier_name,
        receiptCount: Number(s.receipt_count),
        avgLeadTimeDays: new Decimal(s.avg_days).toFixed(2),
      })),
    }
  }

  async getPurchasePriceVariance(
    ctx: DashboardRequestContext,
    granularity: AnalyticsGranularity = 'day',
  ) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, 30)
    const base = await dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId))
    const { series, topSuppliers } =
      await dashboardAnalyticsRepository.getPurchasePriceVarianceTrends(
        ctx,
        dateFrom,
        dateTo,
        granularity,
      )

    let totalVariance = new Decimal(0)
    const formattedSeries = series.map((r) => {
      const val = new Decimal(r.total_variance_amount)
      totalVariance = totalVariance.plus(val)
      return {
        bucketDate: r.bucket_date,
        entryCount: Number(r.entry_count),
        totalVarianceAmount: val.toFixed(base.decimalPlaces),
        avgVariancePercent: new Decimal(r.avg_variance_percent).toFixed(2),
      }
    })

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      granularity,
      currencyCode: base.currencyCode,
      currencyConversionStatus: 'SINGLE_CURRENCY' as const,
      totalVarianceAmount: totalVariance.toFixed(base.decimalPlaces),
      series: formattedSeries,
      topSuppliers: topSuppliers.map((s) => ({
        supplierId: s.supplier_id,
        supplierName: s.supplier_name,
        entryCount: Number(s.entry_count),
        totalVarianceAmount: new Decimal(s.total_variance_amount).toFixed(base.decimalPlaces),
        avgVariancePercent: new Decimal(s.avg_variance_percent).toFixed(2),
      })),
    }
  }

  async getSalesByBranch(ctx: DashboardRequestContext) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, 30)
    const rows = await dashboardAnalyticsRepository.getSalesByBranchRows(ctx, dateFrom, dateTo)

    const grouped = new Map<
      string,
      {
        branchId: bigint
        branchCode: string
        branchName: string
        invoiceCount: number
        entries: Array<{
          currencyId: number
          currencyCode: string
          amount: string
          exchangeRateHint: string
          effectiveDate: string
        }>
      }
    >()

    const allEntries: Array<{
      currencyId: number
      currencyCode: string
      amount: string
      exchangeRateHint: string
      effectiveDate: string
    }> = []

    for (const r of rows) {
      const key = r.branch_id.toString()
      let item = grouped.get(key)
      if (!item) {
        item = {
          branchId: r.branch_id,
          branchCode: r.branch_code,
          branchName: r.branch_name,
          invoiceCount: 0,
          entries: [],
        }
        grouped.set(key, item)
      }
      item.invoiceCount += Number(r.invoice_count)
      const entry = {
        currencyId: r.currency_id,
        currencyCode: r.currency_code,
        amount: r.gross_sales_total,
        exchangeRateHint: r.exchange_rate,
        effectiveDate: dateTo,
      }
      item.entries.push(entry)
      allEntries.push(entry)
    }

    const overallAgg = await dashboardCurrencyService.aggregateToBaseCurrency(
      BigInt(ctx.auth.companyId),
      allEntries,
    )

    const branches = await Promise.all(
      Array.from(grouped.values()).map(async (b) => {
        const agg = await dashboardCurrencyService.aggregateToBaseCurrency(
          BigInt(ctx.auth.companyId),
          b.entries,
        )
        return {
          branchId: b.branchId,
          branchCode: b.branchCode,
          branchName: b.branchName,
          invoiceCount: b.invoiceCount,
          netSalesAmount: agg.totalConvertedAmount,
          currencyConversionStatus: agg.status,
          byCurrency: agg.byCurrency,
        }
      }),
    )

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      granularity: 'day' as const,
      currencyCode: overallAgg.baseCurrencyCode,
      currencyConversionStatus: overallAgg.status,
      byCurrency: overallAgg.byCurrency,
      totalNetSales: overallAgg.totalConvertedAmount,
      branches,
    }
  }

  async getSalesByTerminal(ctx: DashboardRequestContext) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, 30)
    const rows = await dashboardAnalyticsRepository.getSalesByTerminalRows(ctx, dateFrom, dateTo)

    const grouped = new Map<
      string,
      {
        terminalId: string
        terminalCode: string
        terminalName: string
        branchId: bigint
        invoiceCount: number
        entries: Array<{
          currencyId: number
          currencyCode: string
          amount: string
          exchangeRateHint: string
          effectiveDate: string
        }>
      }
    >()

    const allEntries: Array<{
      currencyId: number
      currencyCode: string
      amount: string
      exchangeRateHint: string
      effectiveDate: string
    }> = []

    for (const r of rows) {
      let item = grouped.get(r.terminal_id)
      if (!item) {
        item = {
          terminalId: r.terminal_id,
          terminalCode: r.terminal_code,
          terminalName: r.terminal_name,
          branchId: r.branch_id,
          invoiceCount: 0,
          entries: [],
        }
        grouped.set(r.terminal_id, item)
      }
      item.invoiceCount += Number(r.invoice_count)
      const entry = {
        currencyId: r.currency_id,
        currencyCode: r.currency_code,
        amount: r.gross_sales_total,
        exchangeRateHint: r.exchange_rate,
        effectiveDate: dateTo,
      }
      item.entries.push(entry)
      allEntries.push(entry)
    }

    const overallAgg = await dashboardCurrencyService.aggregateToBaseCurrency(
      BigInt(ctx.auth.companyId),
      allEntries,
    )

    const terminals = await Promise.all(
      Array.from(grouped.values()).map(async (t) => {
        const agg = await dashboardCurrencyService.aggregateToBaseCurrency(
          BigInt(ctx.auth.companyId),
          t.entries,
        )
        return {
          terminalId: t.terminalId,
          terminalCode: t.terminalCode,
          terminalName: t.terminalName,
          branchId: t.branchId,
          invoiceCount: t.invoiceCount,
          netSalesAmount: agg.totalConvertedAmount,
          currencyConversionStatus: agg.status,
          byCurrency: agg.byCurrency,
        }
      }),
    )

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      granularity: 'day' as const,
      currencyCode: overallAgg.baseCurrencyCode,
      currencyConversionStatus: overallAgg.status,
      byCurrency: overallAgg.byCurrency,
      totalNetSales: overallAgg.totalConvertedAmount,
      terminals,
    }
  }

  async getSalesByEmployee(ctx: DashboardRequestContext) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, 30)
    const rows = await dashboardAnalyticsRepository.getSalesByEmployeeRows(ctx, dateFrom, dateTo)

    const grouped = new Map<
      string,
      {
        employeeId: bigint
        employeeCode: string
        employeeName: string
        invoiceCount: number
        entries: Array<{
          currencyId: number
          currencyCode: string
          amount: string
          exchangeRateHint: string
          effectiveDate: string
        }>
      }
    >()
    const allEntries: Array<{
      currencyId: number
      currencyCode: string
      amount: string
      exchangeRateHint: string
      effectiveDate: string
    }> = []

    for (const r of rows) {
      const key = r.employee_id.toString()
      let item = grouped.get(key)
      if (!item) {
        item = {
          employeeId: r.employee_id,
          employeeCode: r.employee_code,
          employeeName: r.employee_name,
          invoiceCount: 0,
          entries: [],
        }
        grouped.set(key, item)
      }
      item.invoiceCount += Number(r.invoice_count)
      const entry = {
        currencyId: r.currency_id,
        currencyCode: r.currency_code,
        amount: r.gross_sales_total,
        exchangeRateHint: r.exchange_rate,
        effectiveDate: dateTo,
      }
      item.entries.push(entry)
      allEntries.push(entry)
    }

    const overallAgg = await dashboardCurrencyService.aggregateToBaseCurrency(
      BigInt(ctx.auth.companyId),
      allEntries,
    )

    const employees = await Promise.all(
      Array.from(grouped.values()).map(async (e) => {
        const agg = await dashboardCurrencyService.aggregateToBaseCurrency(
          BigInt(ctx.auth.companyId),
          e.entries,
        )
        return {
          employeeId: e.employeeId,
          employeeCode: e.employeeCode,
          employeeName: e.employeeName,
          invoiceCount: e.invoiceCount,
          netSalesAmount: agg.totalConvertedAmount,
          currencyConversionStatus: agg.status,
          byCurrency: agg.byCurrency,
        }
      }),
    )

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      granularity: 'day' as const,
      currencyCode: overallAgg.baseCurrencyCode,
      currencyConversionStatus: overallAgg.status,
      byCurrency: overallAgg.byCurrency,
      totalNetSales: overallAgg.totalConvertedAmount,
      employees,
    }
  }

  async getRefundRate(ctx: DashboardRequestContext) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, 30)
    const { salesRows, refundRows } = await dashboardAnalyticsRepository.getRefundRateInputs(
      ctx,
      dateFrom,
      dateTo,
    )

    const salesAgg = await dashboardCurrencyService.aggregateToBaseCurrency(
      BigInt(ctx.auth.companyId),
      salesRows.map((r) => ({
        currencyId: r.currency_id,
        currencyCode: r.currency_code,
        amount: r.sales_amount,
        exchangeRateHint: r.exchange_rate,
        effectiveDate: dateTo,
      })),
    )

    const refundAgg = await dashboardCurrencyService.aggregateToBaseCurrency(
      BigInt(ctx.auth.companyId),
      refundRows.map((r) => ({
        currencyId: r.currency_id,
        currencyCode: r.currency_code,
        amount: r.refund_amount,
        exchangeRateHint: r.exchange_rate,
        effectiveDate: dateTo,
      })),
    )

    const invoiceCount = salesRows.reduce((acc, r) => acc + Number(r.invoice_count), 0)
    const refundCount = refundRows.reduce((acc, r) => acc + Number(r.refund_count), 0)

    const status =
      salesAgg.status === 'PARTIAL_UNCONVERTED' || refundAgg.status === 'PARTIAL_UNCONVERTED'
        ? ('PARTIAL_UNCONVERTED' as const)
        : salesAgg.status === 'CONVERTED' || refundAgg.status === 'CONVERTED'
          ? ('CONVERTED' as const)
          : salesRows.length === 0 && refundRows.length === 0
            ? ('NOT_APPLICABLE' as const)
            : ('SINGLE_CURRENCY' as const)

    let refundAmountRatePercent: string | null = null
    if (
      status !== 'PARTIAL_UNCONVERTED' &&
      salesAgg.totalConvertedAmount !== null &&
      refundAgg.totalConvertedAmount !== null &&
      new Decimal(salesAgg.totalConvertedAmount).gt(0)
    ) {
      refundAmountRatePercent = new Decimal(refundAgg.totalConvertedAmount)
        .div(salesAgg.totalConvertedAmount)
        .times(100)
        .toFixed(2)
    }

    const refundCountRatePercent =
      invoiceCount > 0
        ? new Decimal(refundCount).div(invoiceCount).times(100).toFixed(2)
        : null

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      granularity: 'day' as const,
      currencyCode: salesAgg.baseCurrencyCode,
      currencyConversionStatus: status,
      byCurrency: {
        sales: salesAgg.byCurrency,
        refunds: refundAgg.byCurrency,
      },
      invoiceCount,
      refundCount,
      grossSalesAmount: salesAgg.totalConvertedAmount,
      completedRefundAmount: refundAgg.totalConvertedAmount,
      refundAmountRatePercent,
      refundCountRatePercent,
      rateStatus: invoiceCount === 0 ? ('NO_SALES' as const) : ('OK' as const),
    }
  }

  async getPaymentMix(ctx: DashboardRequestContext) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, 30)
    const rows = await dashboardAnalyticsRepository.getPaymentMixRows(ctx, dateFrom, dateTo)

    const grouped = new Map<
      string,
      {
        paymentMethod: string
        txCount: number
        entries: Array<{
          currencyId: number
          currencyCode: string
          amount: string
          exchangeRateHint: string
          effectiveDate: string
        }>
      }
    >()
    const allEntries: Array<{
      currencyId: number
      currencyCode: string
      amount: string
      exchangeRateHint: string
      effectiveDate: string
    }> = []

    for (const r of rows) {
      let item = grouped.get(r.payment_method)
      if (!item) {
        item = {
          paymentMethod: r.payment_method,
          txCount: 0,
          entries: [],
        }
        grouped.set(r.payment_method, item)
      }
      item.txCount += Number(r.tx_count)
      const entry = {
        currencyId: r.currency_id,
        currencyCode: r.currency_code,
        amount: r.amount_total,
        exchangeRateHint: r.exchange_rate,
        effectiveDate: dateTo,
      }
      item.entries.push(entry)
      allEntries.push(entry)
    }

    const overallAgg = await dashboardCurrencyService.aggregateToBaseCurrency(
      BigInt(ctx.auth.companyId),
      allEntries,
    )
    const overallTotal =
      overallAgg.totalConvertedAmount !== null
        ? new Decimal(overallAgg.totalConvertedAmount)
        : null

    const methods = await Promise.all(
      Array.from(grouped.values()).map(async (m) => {
        const agg = await dashboardCurrencyService.aggregateToBaseCurrency(
          BigInt(ctx.auth.companyId),
          m.entries,
        )
        let sharePercent: string | null = null
        if (
          overallTotal &&
          overallTotal.gt(0) &&
          agg.totalConvertedAmount !== null &&
          overallAgg.status !== 'PARTIAL_UNCONVERTED'
        ) {
          sharePercent = new Decimal(agg.totalConvertedAmount)
            .div(overallTotal)
            .times(100)
            .toFixed(2)
        }
        return {
          paymentMethod: m.paymentMethod,
          transactionCount: m.txCount,
          totalAmount: agg.totalConvertedAmount,
          sharePercent,
          currencyConversionStatus: agg.status,
          byCurrency: agg.byCurrency,
        }
      }),
    )

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      granularity: 'day' as const,
      currencyCode: overallAgg.baseCurrencyCode,
      currencyConversionStatus: overallAgg.status,
      byCurrency: overallAgg.byCurrency,
      totalCollectedAmount: overallAgg.totalConvertedAmount,
      methods,
    }
  }

  async getCashVarianceTrends(
    ctx: DashboardRequestContext,
    granularity: AnalyticsGranularity = 'day',
  ) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, 30)
    const rows = await dashboardAnalyticsRepository.getCashVarianceTrendRows(
      ctx,
      dateFrom,
      dateTo,
      granularity,
    )

    const grouped = new Map<
      string,
      {
        bucketDate: string
        sessionCount: number
        discrepantSessions: number
        netEntries: Array<{
          currencyId: number
          currencyCode: string
          amount: string
          effectiveDate: string
        }>
        absEntries: Array<{
          currencyId: number
          currencyCode: string
          amount: string
          effectiveDate: string
        }>
      }
    >()

    const allAbsEntries: Array<{
      currencyId: number
      currencyCode: string
      amount: string
      effectiveDate: string
    }> = []

    for (const r of rows) {
      let b = grouped.get(r.bucket_date)
      if (!b) {
        b = {
          bucketDate: r.bucket_date,
          sessionCount: 0,
          discrepantSessions: 0,
          netEntries: [],
          absEntries: [],
        }
        grouped.set(r.bucket_date, b)
      }
      b.sessionCount += Number(r.session_count)
      b.discrepantSessions += Number(r.discrepant_sessions)
      b.netEntries.push({
        currencyId: r.currency_id,
        currencyCode: r.currency_code,
        amount: r.net_variance,
        effectiveDate: r.bucket_date,
      })
      const absEntry = {
        currencyId: r.currency_id,
        currencyCode: r.currency_code,
        amount: r.abs_variance,
        effectiveDate: r.bucket_date,
      }
      b.absEntries.push(absEntry)
      allAbsEntries.push(absEntry)
    }

    const overallAbs = await dashboardCurrencyService.aggregateToBaseCurrency(
      BigInt(ctx.auth.companyId),
      allAbsEntries,
    )

    const series = await Promise.all(
      Array.from(grouped.values()).map(async (b) => {
        const netAgg = await dashboardCurrencyService.aggregateToBaseCurrency(
          BigInt(ctx.auth.companyId),
          b.netEntries,
        )
        const absAgg = await dashboardCurrencyService.aggregateToBaseCurrency(
          BigInt(ctx.auth.companyId),
          b.absEntries,
        )
        return {
          bucketDate: b.bucketDate,
          sessionCount: b.sessionCount,
          discrepantSessions: b.discrepantSessions,
          netCashVariance: netAgg.totalConvertedAmount,
          absCashVariance: absAgg.totalConvertedAmount,
          currencyConversionStatus: netAgg.status,
          byCurrency: netAgg.byCurrency,
        }
      }),
    )

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      granularity,
      currencyCode: overallAbs.baseCurrencyCode,
      currencyConversionStatus: overallAbs.status,
      byCurrency: overallAbs.byCurrency,
      totalAbsCashVariance: overallAbs.totalConvertedAmount,
      series,
    }
  }

  async getStockCountTrends(
    ctx: DashboardRequestContext,
    granularity: AnalyticsGranularity = 'month',
  ) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, 90)
    const base = await dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId))
    const hasFinancial = ctx.hasPermission('dashboard.analytics.financial.view')
    const rows = await dashboardAnalyticsRepository.getStockCountTrendRows(
      ctx,
      dateFrom,
      dateTo,
      granularity,
    )

    const series = rows.map((r) => {
      const totalLines = Number(r.total_lines)
      const exactLines = Number(r.exact_match_lines)
      return {
        bucketDate: r.bucket_date,
        sessionCount: Number(r.session_count),
        totalVarianceLines: totalLines,
        accuracyPercent:
          totalLines > 0 ? new Decimal(exactLines).div(totalLines).times(100).toFixed(2) : null,
        shortageQuantity: new Decimal(r.shortage_qty).toFixed(4),
        surplusQuantity: new Decimal(r.surplus_qty).toFixed(4),
        shortageValue: hasFinancial
          ? new Decimal(r.shortage_value).toFixed(base.decimalPlaces)
          : null,
        surplusValue: hasFinancial
          ? new Decimal(r.surplus_value).toFixed(base.decimalPlaces)
          : null,
        netVarianceValue: hasFinancial
          ? new Decimal(r.net_variance_value).toFixed(base.decimalPlaces)
          : null,
      }
    })

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      granularity,
      currencyCode: base.currencyCode,
      currencyConversionStatus: hasFinancial
        ? ('SINGLE_CURRENCY' as const)
        : ('NOT_APPLICABLE' as const),
      financialRedacted: !hasFinancial,
      series,
    }
  }

  async getTransferLeadTime(ctx: DashboardRequestContext) {
    const { dateFrom, dateTo } = resolveAnalyticsWindow(ctx, 90)
    const base = await dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId))
    const rows = await dashboardAnalyticsRepository.getTransferLeadTimeRows(ctx, dateFrom, dateTo)

    const a2d: number[] = []
    const d2r: number[] = []
    const totalHours: number[] = []
    let breachedCount = 0

    const items = rows.map((r) => {
      const approvalToDispatch =
        r.approval_to_dispatch_hours !== null ? Number(r.approval_to_dispatch_hours) : null
      const dispatchToReceipt =
        r.dispatch_to_receipt_hours !== null ? Number(r.dispatch_to_receipt_hours) : null
      const cycle = r.total_cycle_hours !== null ? Number(r.total_cycle_hours) : null

      if (approvalToDispatch !== null && Number.isFinite(approvalToDispatch)) {
        a2d.push(approvalToDispatch)
      }
      if (dispatchToReceipt !== null && Number.isFinite(dispatchToReceipt)) {
        d2r.push(dispatchToReceipt)
      }
      if (cycle !== null && Number.isFinite(cycle)) {
        totalHours.push(cycle)
      }
      const slaBreached = dispatchToReceipt !== null && dispatchToReceipt > r.sla_hours
      if (slaBreached) breachedCount += 1

      return {
        transferId: r.transfer_id,
        transferNumber: r.transfer_number,
        sourceWarehouseName: r.source_warehouse_name,
        destinationWarehouseName: r.destination_warehouse_name,
        approvalToDispatchHours:
          approvalToDispatch !== null ? approvalToDispatch.toFixed(2) : null,
        dispatchToReceiptHours: dispatchToReceipt !== null ? dispatchToReceipt.toFixed(2) : null,
        totalCycleHours: cycle !== null ? cycle.toFixed(2) : null,
        slaHours: r.sla_hours,
        slaBreached,
      }
    })

    const avg = (arr: number[]) =>
      arr.length > 0 ? (arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2) : null

    return {
      isHistorical: true as const,
      period: { dateFrom, dateTo },
      granularity: 'day' as const,
      currencyCode: base.currencyCode,
      currencyConversionStatus: 'NOT_APPLICABLE' as const,
      summary: {
        transferCount: items.length,
        avgApprovalToDispatchHours: avg(a2d),
        avgDispatchToReceiptHours: avg(d2r),
        avgTotalCycleHours: avg(totalHours),
        slaBreachCount: breachedCount,
        slaBreachRatePercent:
          d2r.length > 0 ? new Decimal(breachedCount).div(d2r.length).times(100).toFixed(2) : null,
      },
      items,
    }
  }
}

export const dashboardAnalyticsService = new DashboardAnalyticsService()
