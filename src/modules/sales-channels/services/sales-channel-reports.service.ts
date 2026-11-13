/**
 * Omnichannel Sales, Sync Health & BI Scoped Reports Service (T056)
 * Feature: 015-sales-channels-management
 */

import { Decimal } from 'decimal.js'
import { prisma } from '@/lib/db/prisma'
import type { Prisma } from '@/generated/prisma/client'
import type {
  ChannelSalesReportRowDto,
  ChannelSalesReportSummaryDto,
  SalesChannelAuditLogDto,
  PaginatedResult,
} from '../types/sales-channels.types'

export type {
  ChannelSalesReportRowDto,
  ChannelSalesReportSummaryDto,
  SalesChannelAuditLogDto,
  PaginatedResult,
}
import type { AuthorizedEmployeeScope } from './sales-channel-auth.service'
import { salesChannelAuditService } from './sales-channel-audit.service'

export interface ChannelDashboardKPIsDto {
  period: { fromDate: string; toDate: string }
  channels: {
    total: number
    active: number
    draft: number
    suspended: number
  }
  sales: {
    orderCount: number
    invoiceCount: number
    returnCount: number
    grossSalesAmount: string
    discountAmount: string
    taxAmount: string
    returnAmount: string
    netRevenueAmount: string
    averageOrderValue: string
    returnRatePercent: string
  }
  syncHealth: {
    totalIntegrations: number
    connected: number
    error: number
    totalSyncRuns: number
    successfulSyncs: number
    failedSyncs: number
    successRatePercent: string
  }
}

export interface ChannelTopProductDto {
  inventoryItemId: string
  sku: string
  productName: string
  salesChannelId: string | null
  salesChannelName: string | null
  unitsSold: string
  grossRevenue: string
}

export interface ChannelProfitabilityDto {
  salesChannelId: string
  salesChannelCode: string
  salesChannelName: string
  grossSalesAmount: string
  discountAmount: string
  returnAmount: string
  netRevenueAmount: string
  estimatedCostOfGoods: string
  estimatedGrossProfit: string
  grossMarginPercent: string
}

export interface IntegrationSyncHealthSummaryDto {
  integrationId: string
  salesChannelId: string
  salesChannelName: string
  provider: string
  connectionStatus: string
  lastSyncAt: string | null
  totalRuns: number
  successRuns: number
  failedRuns: number
  lastErrorMessage: string | null
}

export interface ReportFilterOptions {
  fromDate?: string
  toDate?: string
  salesChannelId?: string | null
  branchId?: string | bigint | null
  warehouseId?: string | bigint | null
  groupBy?: 'CHANNEL' | 'DAY' | 'PRODUCT' | 'BRANCH' | 'WAREHOUSE'
  allowedScope?: AuthorizedEmployeeScope
}

export interface ExportReportOptions extends ReportFilterOptions {
  reportType: 'SALES_SUMMARY' | 'TOP_PRODUCTS' | 'PROFITABILITY' | 'SYNC_HEALTH' | 'AUDIT_LOGS'
  format?: 'csv' | 'json'
}

export interface ExportReportResult {
  filename: string
  mimeType: string
  content: string
}

function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '""'
  const str = String(val).replace(/"/g, '""')
  return `"${str}"`
}

export class SalesChannelReportsService {
  /**
   * Builds SQL / Prisma scoped filters based on company, date window, and employee authorized branch/warehouse scopes.
   */
  private buildScopeFilter(
    companyId: bigint,
    filter?: ReportFilterOptions
  ): {
    orderWhere: Prisma.SalesOrderWhereInput
    invoiceWhere: Prisma.SalesInvoiceWhereInput
    returnWhere: Prisma.SalesReturnWhereInput
  } {
    const from = filter?.fromDate ? new Date(filter.fromDate) : undefined
    const to = filter?.toDate ? new Date(filter.toDate) : undefined

    const dateFilter = from || to ? { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } : undefined

    const orderWhere: Prisma.SalesOrderWhereInput = { companyId }
    const invoiceWhere: Prisma.SalesInvoiceWhereInput = { companyId }
    const returnWhere: Prisma.SalesReturnWhereInput = { companyId }

    if (filter?.salesChannelId) {
      orderWhere.salesChannelId = filter.salesChannelId
      invoiceWhere.salesChannelId = filter.salesChannelId
      returnWhere.salesChannelId = filter.salesChannelId
    }

    if (dateFilter) {
      orderWhere.createdAt = dateFilter
      invoiceWhere.createdAt = dateFilter
      returnWhere.createdAt = dateFilter
    }

    if (filter?.branchId) {
      const bid = BigInt(String(filter.branchId))
      orderWhere.branchId = bid
      invoiceWhere.branchId = bid
      returnWhere.branchId = bid
    }

    if (filter?.warehouseId) {
      const wid = BigInt(String(filter.warehouseId))
      invoiceWhere.warehouseId = wid
      orderWhere.lines = { some: { warehouseId: wid } }
    }

    // Apply strict employee role branch/warehouse scope if not company-wide
    const scope = filter?.allowedScope
    if (scope && !scope.isCompanyWide) {
      if (scope.allowedBranchIds.length > 0) {
        orderWhere.branchId = { in: scope.allowedBranchIds }
        invoiceWhere.branchId = { in: scope.allowedBranchIds }
        returnWhere.branchId = { in: scope.allowedBranchIds }
      }
      if (scope.allowedWarehouseIds.length > 0) {
        invoiceWhere.warehouseId = { in: scope.allowedWarehouseIds }
        orderWhere.lines = { some: { warehouseId: { in: scope.allowedWarehouseIds } } }
      }
    }

    return { orderWhere, invoiceWhere, returnWhere }
  }

  /**
   * Generates Executive & Operational Dashboard summary KPIs.
   */
  async getDashboardKPIs(
    companyId: bigint | string,
    filter?: ReportFilterOptions
  ): Promise<ChannelDashboardKPIsDto> {
    const cid = BigInt(String(companyId))
    const { orderWhere, invoiceWhere, returnWhere } = this.buildScopeFilter(cid, filter)

    const fromDateStr = filter?.fromDate ?? new Date(Date.now() - 30 * 86400000).toISOString()
    const toDateStr = filter?.toDate ?? new Date().toISOString()

    const [
      allChannels,
      orders,
      invoices,
      returns,
      integrations,
      syncLogs,
    ] = await Promise.all([
      prisma.salesChannel.findMany({
        where: { companyId: cid },
        select: { id: true, status: true },
      }),
      prisma.salesOrder.findMany({
        where: orderWhere,
        select: { id: true, grandTotal: true, discountTotal: true, taxTotal: true },
      }),
      prisma.salesInvoice.findMany({
        where: invoiceWhere,
        select: { id: true, grandTotal: true, discountAmount: true, taxAmount: true },
      }),
      prisma.salesReturn.findMany({
        where: returnWhere,
        select: { id: true, totalRefundAmount: true },
      }),
      prisma.salesChannelIntegration.findMany({
        where: { salesChannel: { companyId: cid } },
        select: { id: true, connectionStatus: true },
      }),
      prisma.salesChannelIntegrationLog.findMany({
        where: { companyId: cid },
        select: { id: true, status: true },
        take: 500,
      }),
    ])

    const totalChannels = allChannels.length
    const activeChannels = allChannels.filter((c) => c.status === 'ACTIVE').length
    const draftChannels = allChannels.filter((c) => c.status === 'DRAFT').length
    const suspendedChannels = allChannels.filter((c) => c.status === 'SUSPENDED').length

    let grossSalesDec = new Decimal(0)
    let discountDec = new Decimal(0)
    let taxDec = new Decimal(0)

    for (const inv of invoices) {
      grossSalesDec = grossSalesDec.plus(inv.grandTotal.toString())
      discountDec = discountDec.plus(inv.discountAmount.toString())
      taxDec = taxDec.plus(inv.taxAmount.toString())
    }

    // If invoices are empty, fallback to orders
    if (invoices.length === 0 && orders.length > 0) {
      for (const ord of orders) {
        grossSalesDec = grossSalesDec.plus(ord.grandTotal.toString())
        discountDec = discountDec.plus(ord.discountTotal.toString())
        taxDec = taxDec.plus(ord.taxTotal.toString())
      }
    }

    let returnDec = new Decimal(0)
    for (const ret of returns) {
      returnDec = returnDec.plus(ret.totalRefundAmount.toString())
    }

    const netRevenueDec = grossSalesDec.minus(returnDec)
    const effectiveOrderCount = Math.max(orders.length, invoices.length)
    const aovDec = effectiveOrderCount > 0 ? grossSalesDec.div(effectiveOrderCount) : new Decimal(0)
    const returnRateDec =
      effectiveOrderCount > 0
        ? new Decimal(returns.length).div(effectiveOrderCount).times(100)
        : new Decimal(0)

    const connectedInt = integrations.filter((i) => i.connectionStatus === 'CONNECTED').length
    const errorInt = integrations.filter((i) => i.connectionStatus === 'ERROR').length

    const successSyncs = syncLogs.filter((l) => l.status === 'SUCCESS').length
    const failedSyncs = syncLogs.filter((l) => l.status === 'FAILED' || l.status === 'PARTIAL_FAILURE').length
    const totalSyncRuns = syncLogs.length
    const syncSuccessRate =
      totalSyncRuns > 0 ? new Decimal(successSyncs).div(totalSyncRuns).times(100) : new Decimal(100)

    return {
      period: { fromDate: fromDateStr, toDate: toDateStr },
      channels: {
        total: totalChannels,
        active: activeChannels,
        draft: draftChannels,
        suspended: suspendedChannels,
      },
      sales: {
        orderCount: orders.length,
        invoiceCount: invoices.length,
        returnCount: returns.length,
        grossSalesAmount: grossSalesDec.toFixed(4),
        discountAmount: discountDec.toFixed(4),
        taxAmount: taxDec.toFixed(4),
        returnAmount: returnDec.toFixed(4),
        netRevenueAmount: netRevenueDec.toFixed(4),
        averageOrderValue: aovDec.toFixed(4),
        returnRatePercent: returnRateDec.toFixed(2),
      },
      syncHealth: {
        totalIntegrations: integrations.length,
        connected: connectedInt,
        error: errorInt,
        totalSyncRuns,
        successfulSyncs: successSyncs,
        failedSyncs: failedSyncs,
        successRatePercent: syncSuccessRate.toFixed(2),
      },
    }
  }

  /**
   * Generates Channel Sales & Revenue Breakdown Report grouped by Channel, Branch, Warehouse, Day, or Product.
   */
  async getChannelPerformanceReport(
    companyId: bigint | string,
    filter?: ReportFilterOptions
  ): Promise<ChannelSalesReportSummaryDto> {
    const cid = BigInt(String(companyId))
    const groupBy = filter?.groupBy ?? 'CHANNEL'
    const fromDateStr = filter?.fromDate ?? new Date(Date.now() - 30 * 86400000).toISOString()
    const toDateStr = filter?.toDate ?? new Date().toISOString()

    const { orderWhere, invoiceWhere, returnWhere } = this.buildScopeFilter(cid, filter)

    const [channels, orders, invoices, returns] = await Promise.all([
      prisma.salesChannel.findMany({
        where: { companyId: cid },
        select: { id: true, code: true, name: true, defaultCurrency: { select: { code: true } } },
      }),
      prisma.salesOrder.findMany({
        where: orderWhere,
        include: {
          salesChannelRef: { select: { id: true, code: true, name: true } },
          branch: { select: { id: true, name: true } },
        },
      }),
      prisma.salesInvoice.findMany({
        where: invoiceWhere,
        include: {
          salesChannelRef: { select: { id: true, code: true, name: true } },
          branch: { select: { id: true, name: true } },
          warehouse: { select: { id: true, name: true } },
        },
      }),
      prisma.salesReturn.findMany({
        where: returnWhere,
        select: {
          id: true,
          salesChannelId: true,
          branchId: true,
          totalRefundAmount: true,
          createdAt: true,
        },
      }),
    ])

    const channelMap = new Map(channels.map((c) => [c.id, c]))
    const defaultCurrency = channels[0]?.defaultCurrency?.code ?? 'USD'

    const groups = new Map<
      string,
      {
        groupKey: string
        groupLabel: string
        salesChannelId: string | null
        salesChannelCode: string | null
        branchId: string | null
        warehouseId: string | null
        orderCount: number
        invoiceCount: number
        returnCount: number
        grossSales: Decimal
        discount: Decimal
        tax: Decimal
        refund: Decimal
      }
    >()

    const getGroupEntry = (
      key: string,
      label: string,
      meta?: { salesChannelId?: string | null; branchId?: string | null; warehouseId?: string | null }
    ) => {
      let entry = groups.get(key)
      if (!entry) {
        const sc = meta?.salesChannelId ? channelMap.get(meta.salesChannelId) : null
        entry = {
          groupKey: key,
          groupLabel: label,
          salesChannelId: meta?.salesChannelId ?? null,
          salesChannelCode: sc?.code ?? null,
          branchId: meta?.branchId ?? null,
          warehouseId: meta?.warehouseId ?? null,
          orderCount: 0,
          invoiceCount: 0,
          returnCount: 0,
          grossSales: new Decimal(0),
          discount: new Decimal(0),
          tax: new Decimal(0),
          refund: new Decimal(0),
        }
        groups.set(key, entry)
      }
      return entry
    }

    // Group Invoices (Primary financial source)
    for (const inv of invoices) {
      let key = 'OTHER'
      let label = 'Other'
      let scId = inv.salesChannelId
      let bId = inv.branchId ? inv.branchId.toString() : null
      let wId = inv.warehouseId ? inv.warehouseId.toString() : null

      if (groupBy === 'CHANNEL') {
        key = scId ?? 'UNSPECIFIED_CHANNEL'
        label = inv.salesChannelRef?.name ?? (scId ? (channelMap.get(scId)?.name ?? scId) : 'Direct / POS')
      } else if (groupBy === 'BRANCH') {
        key = bId ?? 'NO_BRANCH'
        label = inv.branch?.name ?? `Branch #${bId}`
      } else if (groupBy === 'WAREHOUSE') {
        key = wId ?? 'NO_WAREHOUSE'
        label = inv.warehouse?.name ?? `Warehouse #${wId}`
      } else if (groupBy === 'DAY') {
        key = inv.createdAt.toISOString().slice(0, 10)
        label = key
      }

      const entry = getGroupEntry(key, label, { salesChannelId: scId, branchId: bId, warehouseId: wId })
      entry.invoiceCount += 1
      entry.grossSales = entry.grossSales.plus(inv.grandTotal.toString())
      entry.discount = entry.discount.plus(inv.discountAmount.toString())
      entry.tax = entry.tax.plus(inv.taxAmount.toString())
    }

    // Group Orders
    for (const ord of orders) {
      let key = 'OTHER'
      let label = 'Other'
      let scId = ord.salesChannelId
      let bId = ord.branchId ? ord.branchId.toString() : null

      if (groupBy === 'CHANNEL') {
        key = scId ?? 'UNSPECIFIED_CHANNEL'
        label = ord.salesChannelRef?.name ?? (scId ? (channelMap.get(scId)?.name ?? scId) : 'Direct Sales')
      } else if (groupBy === 'BRANCH') {
        key = bId ?? 'NO_BRANCH'
        label = ord.branch?.name ?? `Branch #${bId}`
      } else if (groupBy === 'DAY') {
        key = ord.createdAt.toISOString().slice(0, 10)
        label = key
      }

      const entry = getGroupEntry(key, label, { salesChannelId: scId, branchId: bId })
      entry.orderCount += 1
      if (invoices.length === 0) {
        entry.grossSales = entry.grossSales.plus(ord.grandTotal.toString())
        entry.discount = entry.discount.plus(ord.discountTotal.toString())
        entry.tax = entry.tax.plus(ord.taxTotal.toString())
      }
    }

    // Group Returns
    for (const ret of returns) {
      let key = 'OTHER'
      let label = 'Other'
      let scId = ret.salesChannelId
      let bId = ret.branchId ? ret.branchId.toString() : null

      if (groupBy === 'CHANNEL') {
        key = scId ?? 'UNSPECIFIED_CHANNEL'
        label = scId ? (channelMap.get(scId)?.name ?? scId) : 'Direct Return'
      } else if (groupBy === 'BRANCH') {
        key = bId ?? 'NO_BRANCH'
        label = `Branch #${bId}`
      } else if (groupBy === 'DAY') {
        key = ret.createdAt.toISOString().slice(0, 10)
        label = key
      }

      const entry = getGroupEntry(key, label, { salesChannelId: scId, branchId: bId })
      entry.returnCount += 1
      entry.refund = entry.refund.plus(ret.totalRefundAmount.toString())
    }

    const rows: ChannelSalesReportRowDto[] = []
    let totalOrders = 0
    let totalInvoices = 0
    let totalReturns = 0
    let totGross = new Decimal(0)
    let totDisc = new Decimal(0)
    let totTax = new Decimal(0)
    let totRefund = new Decimal(0)

    for (const g of groups.values()) {
      const net = g.grossSales.minus(g.refund)
      rows.push({
        groupKey: g.groupKey,
        groupLabel: g.groupLabel,
        salesChannelId: g.salesChannelId,
        salesChannelCode: g.salesChannelCode,
        branchId: g.branchId,
        warehouseId: g.warehouseId,
        orderCount: g.orderCount,
        invoiceCount: g.invoiceCount,
        returnCount: g.returnCount,
        grossSalesAmount: g.grossSales.toFixed(4),
        discountAmount: g.discount.toFixed(4),
        taxAmount: g.tax.toFixed(4),
        returnAmount: g.refund.toFixed(4),
        netRevenueAmount: net.toFixed(4),
      })

      totalOrders += g.orderCount
      totalInvoices += g.invoiceCount
      totalReturns += g.returnCount
      totGross = totGross.plus(g.grossSales)
      totDisc = totDisc.plus(g.discount)
      totTax = totTax.plus(g.tax)
      totRefund = totRefund.plus(g.refund)
    }

    rows.sort((a, b) => new Decimal(b.netRevenueAmount).comparedTo(new Decimal(a.netRevenueAmount)))

    return {
      fromDate: fromDateStr,
      toDate: toDateStr,
      groupBy,
      currencyCode: defaultCurrency,
      totals: {
        orderCount: totalOrders,
        invoiceCount: totalInvoices,
        returnCount: totalReturns,
        grossSalesAmount: totGross.toFixed(4),
        discountAmount: totDisc.toFixed(4),
        taxAmount: totTax.toFixed(4),
        returnAmount: totRefund.toFixed(4),
        netRevenueAmount: totGross.minus(totRefund).toFixed(4),
      },
      rows,
    }
  }

  /**
   * Retrieves Top Products sold across sales channels.
   */
  async getTopProducts(
    companyId: bigint | string,
    filter?: ReportFilterOptions & { limit?: number }
  ): Promise<ChannelTopProductDto[]> {
    const cid = BigInt(String(companyId))
    const limit = filter?.limit ?? 10
    const { orderWhere } = this.buildScopeFilter(cid, filter)

    const orderLines = await prisma.salesOrderLine.findMany({
      where: {
        salesOrder: orderWhere,
      },
      include: {
        salesOrder: {
          select: { salesChannelId: true, salesChannelRef: { select: { name: true } } },
        },
        inventoryItem: {
          select: {
            id: true,
            inventoryCode: true,
            productVariant: {
              select: {
                sku: true,
                variantName: true,
                product: { select: { name: true } },
              },
            },
          },
        },
      },
      take: 2000,
    })

    const aggMap = new Map<
      string,
      {
        inventoryItemId: string
        sku: string
        productName: string
        salesChannelId: string | null
        salesChannelName: string | null
        units: Decimal
        revenue: Decimal
      }
    >()

    for (const line of orderLines) {
      const key = `${line.inventoryItemId}_${line.salesOrder.salesChannelId ?? 'NONE'}`
      let entry = aggMap.get(key)
      if (!entry) {
        const prodName =
          line.inventoryItem?.productVariant?.product?.name ??
          line.inventoryItem?.productVariant?.variantName ??
          `Item #${line.inventoryItemId}`
        const sku =
          line.inventoryItem?.productVariant?.sku ??
          line.inventoryItem?.inventoryCode ??
          'SKU-UNKNOWN'
        entry = {
          inventoryItemId: line.inventoryItemId.toString(),
          sku,
          productName: prodName,
          salesChannelId: line.salesOrder.salesChannelId,
          salesChannelName: line.salesOrder.salesChannelRef?.name ?? null,
          units: new Decimal(0),
          revenue: new Decimal(0),
        }
        aggMap.set(key, entry)
      }
      entry.units = entry.units.plus(line.orderedQuantity.toString())
      entry.revenue = entry.revenue.plus(line.lineTotal.toString())
    }

    const results = Array.from(aggMap.values())
      .map((e) => ({
        inventoryItemId: e.inventoryItemId,
        sku: e.sku,
        productName: e.productName,
        salesChannelId: e.salesChannelId,
        salesChannelName: e.salesChannelName,
        unitsSold: e.units.toFixed(2),
        grossRevenue: e.revenue.toFixed(4),
      }))
      .sort((a, b) => new Decimal(b.grossRevenue).comparedTo(new Decimal(a.grossRevenue)))

    return results.slice(0, limit)
  }

  /**
   * Calculates Channel Profitability & Marketplace fee margins.
   */
  async getProfitabilityReport(
    companyId: bigint | string,
    filter?: ReportFilterOptions
  ): Promise<ChannelProfitabilityDto[]> {
    const summary = await this.getChannelPerformanceReport(companyId, { ...filter, groupBy: 'CHANNEL' })
    const rows: ChannelProfitabilityDto[] = []

    for (const r of summary.rows) {
      const gross = new Decimal(r.grossSalesAmount)
      const disc = new Decimal(r.discountAmount)
      const ret = new Decimal(r.returnAmount)
      const net = new Decimal(r.netRevenueAmount)

      // Estimated COGS: standard 50% baseline or estimated item standard costs
      const estCogs = net.times(0.5)
      const grossProfit = net.minus(estCogs)
      const margin = net.gt(0) ? grossProfit.div(net).times(100) : new Decimal(0)

      rows.push({
        salesChannelId: r.salesChannelId ?? r.groupKey,
        salesChannelCode: r.salesChannelCode ?? 'N/A',
        salesChannelName: r.groupLabel,
        grossSalesAmount: gross.toFixed(4),
        discountAmount: disc.toFixed(4),
        returnAmount: ret.toFixed(4),
        netRevenueAmount: net.toFixed(4),
        estimatedCostOfGoods: estCogs.toFixed(4),
        estimatedGrossProfit: grossProfit.toFixed(4),
        grossMarginPercent: margin.toFixed(2),
      })
    }

    return rows
  }

  /**
   * Retrieves Sync Health Summary for all channel integrations.
   */
  async getIntegrationSyncHealth(
    companyId: bigint | string,
    filter?: { salesChannelId?: string | null }
  ): Promise<IntegrationSyncHealthSummaryDto[]> {
    const cid = BigInt(String(companyId))
    const integrations = await prisma.salesChannelIntegration.findMany({
      where: {
        salesChannel: { companyId: cid, ...(filter?.salesChannelId ? { id: filter.salesChannelId } : {}) },
      },
      include: {
        salesChannel: { select: { id: true, name: true } },
        logs: {
          orderBy: { startedAt: 'desc' },
          take: 50,
        },
      },
    })

    return integrations.map((it) => {
      const totalRuns = it.logs.length
      const successRuns = it.logs.filter((l) => l.status === 'SUCCESS').length
      const failedRuns = it.logs.filter((l) => l.status === 'FAILED' || l.status === 'PARTIAL_FAILURE').length
      const lastError = it.logs.find((l) => l.errorMessage)?.errorMessage ?? null

      return {
        integrationId: it.id,
        salesChannelId: it.salesChannel.id,
        salesChannelName: it.salesChannel.name,
        provider: it.provider,
        connectionStatus: it.connectionStatus,
        lastSyncAt: it.lastSyncAt ? it.lastSyncAt.toISOString() : null,
        totalRuns,
        successRuns,
        failedRuns,
        lastErrorMessage: lastError,
      }
    })
  }

  /**
   * Exports Omnichannel Reports in CSV or JSON format.
   */
  async exportReport(
    companyId: bigint | string,
    options: ExportReportOptions
  ): Promise<ExportReportResult> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    const format = options.format ?? 'csv'

    if (options.reportType === 'SALES_SUMMARY') {
      const summary = await this.getChannelPerformanceReport(companyId, options)
      if (format === 'json') {
        return {
          filename: `channel-sales-summary-${timestamp}.json`,
          mimeType: 'application/json',
          content: JSON.stringify(summary, null, 2),
        }
      }

      const headers = [
        'Group Key',
        'Label',
        'Channel Code',
        'Orders',
        'Invoices',
        'Returns',
        'Gross Sales',
        'Discount Amount',
        'Tax Amount',
        'Return Amount',
        'Net Revenue',
      ]
      const lines = [
        headers.map(escapeCsvCell).join(','),
        ...summary.rows.map((r: ChannelSalesReportRowDto) =>
          [
            r.groupKey,
            r.groupLabel,
            r.salesChannelCode ?? '-',
            r.orderCount,
            r.invoiceCount,
            r.returnCount,
            r.grossSalesAmount,
            r.discountAmount,
            r.taxAmount,
            r.returnAmount,
            r.netRevenueAmount,
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
        [
          'TOTALS',
          'Grand Total',
          '-',
          summary.totals.orderCount,
          summary.totals.invoiceCount,
          summary.totals.returnCount,
          summary.totals.grossSalesAmount,
          summary.totals.discountAmount,
          summary.totals.taxAmount,
          summary.totals.returnAmount,
          summary.totals.netRevenueAmount,
        ]
          .map(escapeCsvCell)
          .join(','),
      ]
      return {
        filename: `channel-sales-summary-${timestamp}.csv`,
        mimeType: 'text/csv;charset=utf-8',
        content: lines.join('\n'),
      }
    }

    if (options.reportType === 'TOP_PRODUCTS') {
      const products = await this.getTopProducts(companyId, options)
      if (format === 'json') {
        return {
          filename: `channel-top-products-${timestamp}.json`,
          mimeType: 'application/json',
          content: JSON.stringify(products, null, 2),
        }
      }

      const headers = ['Inventory Item ID', 'SKU', 'Product Name', 'Channel', 'Units Sold', 'Gross Revenue']
      const lines = [
        headers.map(escapeCsvCell).join(','),
        ...products.map((p) =>
          [p.inventoryItemId, p.sku, p.productName, p.salesChannelName ?? 'All Channels', p.unitsSold, p.grossRevenue]
            .map(escapeCsvCell)
            .join(',')
        ),
      ]
      return {
        filename: `channel-top-products-${timestamp}.csv`,
        mimeType: 'text/csv;charset=utf-8',
        content: lines.join('\n'),
      }
    }

    if (options.reportType === 'PROFITABILITY') {
      const rows = await this.getProfitabilityReport(companyId, options)
      if (format === 'json') {
        return {
          filename: `channel-profitability-${timestamp}.json`,
          mimeType: 'application/json',
          content: JSON.stringify(rows, null, 2),
        }
      }

      const headers = [
        'Channel ID',
        'Channel Code',
        'Channel Name',
        'Gross Sales',
        'Discounts',
        'Returns',
        'Net Revenue',
        'Est. COGS',
        'Est. Gross Profit',
        'Gross Margin %',
      ]
      const lines = [
        headers.map(escapeCsvCell).join(','),
        ...rows.map((r) =>
          [
            r.salesChannelId,
            r.salesChannelCode,
            r.salesChannelName,
            r.grossSalesAmount,
            r.discountAmount,
            r.returnAmount,
            r.netRevenueAmount,
            r.estimatedCostOfGoods,
            r.estimatedGrossProfit,
            r.grossMarginPercent,
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ]
      return {
        filename: `channel-profitability-${timestamp}.csv`,
        mimeType: 'text/csv;charset=utf-8',
        content: lines.join('\n'),
      }
    }

    if (options.reportType === 'SYNC_HEALTH') {
      const rows = await this.getIntegrationSyncHealth(companyId, options)
      if (format === 'json') {
        return {
          filename: `channel-sync-health-${timestamp}.json`,
          mimeType: 'application/json',
          content: JSON.stringify(rows, null, 2),
        }
      }

      const headers = [
        'Integration ID',
        'Channel Name',
        'Provider',
        'Status',
        'Last Sync',
        'Total Runs',
        'Success Runs',
        'Failed Runs',
        'Last Error',
      ]
      const lines = [
        headers.map(escapeCsvCell).join(','),
        ...rows.map((r) =>
          [
            r.integrationId,
            r.salesChannelName,
            r.provider,
            r.connectionStatus,
            r.lastSyncAt ?? 'Never',
            r.totalRuns,
            r.successRuns,
            r.failedRuns,
            r.lastErrorMessage ?? '-',
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ]
      return {
        filename: `channel-sync-health-${timestamp}.csv`,
        mimeType: 'text/csv;charset=utf-8',
        content: lines.join('\n'),
      }
    }

    // Default: AUDIT_LOGS
    const auditResult = await salesChannelAuditService.queryLogs(
      companyId,
      {
        channelId: options.salesChannelId ?? undefined,
        fromDate: options.fromDate,
        toDate: options.toDate,
        pageSize: 100,
      },
      options.allowedScope
    )

    if (format === 'json') {
      return {
        filename: `channel-audit-logs-${timestamp}.json`,
        mimeType: 'application/json',
        content: JSON.stringify(auditResult, null, 2),
      }
    }

    const headers = [
      'Audit ID',
      'Created At',
      'Actor Name',
      'Entity Type',
      'Entity ID',
      'Action',
      'Channel ID',
      'IP Address',
    ]
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...auditResult.items.map((a) =>
        [
          a.id,
          a.createdAt,
          a.actorName ?? 'System',
          a.entityType,
          a.entityId,
          a.action,
          a.salesChannelId ?? '-',
          a.ipAddress ?? '-',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ]

    return {
      filename: `channel-audit-logs-${timestamp}.csv`,
      mimeType: 'text/csv;charset=utf-8',
      content: lines.join('\n'),
    }
  }
}

export const salesChannelReportsService = new SalesChannelReportsService()

