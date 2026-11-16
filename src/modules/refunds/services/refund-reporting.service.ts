/**
 * Scoped Refund Dashboard & 15 Operational/Financial Reports Service (T063).
 * Enforces RBAC permission (`refunds.reports.view`) and branch/warehouse access scoping,
 * and reconciles financial totals directly against settled PaymentTransaction (`CUSTOMER_REFUND`).
 */

import Decimal from 'decimal.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/db/prisma'
import type { RefundReportQueryInput } from '../schemas/refund.schema'
import {
  refundAuthorizationService,
  type RefundActorContext,
} from './refund-authorization.service'

export interface ReportRow {
  key: string
  label: string
  count: number
  requestedAmount: string
  settledAmount: string
  extra?: Record<string, string | number | boolean | null>
}

export interface RefundDashboardSummaryDTO {
  totalRefundsToday: string
  totalRefundsMonth: string
  totalSettledAmount: string
  totalSalesVolume: string
  refundRatePercent: string
  refundCount: number
  pendingApprovals: number
  pendingInspections: number
  failedPayments: number
  byBranch: Array<{ branchId: string; branchName: string; count: number; amount: string }>
  byMethod: Array<{ paymentMethod: string; count: number; amount: string }>
  byReason: Array<{ reasonCode: string; reasonNameEn: string; reasonNameAr: string; count: number; amount: string }>
  byStatus: Array<{ status: string; count: number; amount: string }>
}

export interface RefundReportResultDTO {
  reportType: string
  columns: Array<{ key: string; label: string }>
  rows: Array<Record<string, string | number | boolean | null>>
  totals: {
    rowCount: number
    requestedAmount: string
    settledAmount: string
  }
  generatedAt: string
}

export class RefundReportingService {
  private async resolveScopedBranchFilter(
    actor: RefundActorContext,
    requestedBranchId?: string,
  ): Promise<{ branchIds: bigint[] | null; createdBy?: bigint }> {
    const scope = await refundAuthorizationService.resolveScope(actor)
    if (requestedBranchId) {
      const bId = BigInt(requestedBranchId)
      await refundAuthorizationService.assertBranchAccess(actor, bId)
      return {
        branchIds: [bId],
        ...(scope.viewLevel === 'OWN' ? { createdBy: actor.employeeId } : {}),
      }
    }
    if (scope.viewLevel === 'ALL') {
      return { branchIds: null }
    }
    return {
      branchIds: scope.allowedBranchIds.length > 0 ? scope.allowedBranchIds : [-1n],
      ...(scope.viewLevel === 'OWN' ? { createdBy: actor.employeeId } : {}),
    }
  }

  private buildWhereClause(
    companyId: bigint,
    scopeFilter: { branchIds: bigint[] | null; createdBy?: bigint },
    filters: {
      storeId?: string
      salesChannelId?: string
      dateFrom?: string
      dateTo?: string
    },
  ): Prisma.RefundRequestWhereInput {
    const createdAt: Prisma.DateTimeFilter = {}
    if (filters.dateFrom) createdAt.gte = new Date(filters.dateFrom)
    if (filters.dateTo) {
      const end = new Date(filters.dateTo)
      end.setUTCHours(23, 59, 59, 999)
      createdAt.lte = end
    }

    return {
      companyId,
      ...(scopeFilter.branchIds ? { branchId: { in: scopeFilter.branchIds } } : {}),
      ...(scopeFilter.createdBy ? { createdBy: scopeFilter.createdBy } : {}),
      ...(filters.storeId ? { storeId: filters.storeId } : {}),
      ...(filters.salesChannelId ? { salesChannelId: filters.salesChannelId } : {}),
      ...(Object.keys(createdAt).length > 0 ? { createdAt } : {}),
    }
  }

  async getDashboardSummary(
    actor: RefundActorContext,
    filters: {
      branchId?: string
      storeId?: string
      salesChannelId?: string
      dateFrom?: string
      dateTo?: string
    } = {},
  ): Promise<RefundDashboardSummaryDTO> {
    await refundAuthorizationService.assertPermission(actor, 'refunds.reports.view', {
      branchId: filters.branchId ? BigInt(filters.branchId) : null,
    })
    const scopeFilter = await this.resolveScopedBranchFilter(actor, filters.branchId)
    const where = this.buildWhereClause(actor.companyId, scopeFilter, filters)
    const scopedBranches = scopeFilter.branchIds

    const now = new Date()
    const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))

    const [requests, settledPayments, salesAgg] = await Promise.all([
      prisma.refundRequest.findMany({
        where,
        select: {
          id: true,
          branchId: true,
          status: true,
          paymentStatus: true,
          inventoryStatus: true,
          requiresPhysicalReturn: true,
          totalAmount: true,
          refundedAmount: true,
          createdAt: true,
          branch: { select: { name: true } },
          reason: { select: { code: true, nameEn: true, nameAr: true } },
        },
      }),
      prisma.refundPayment.findMany({
        where: {
          companyId: actor.companyId,
          status: 'REFUNDED',
          paymentTransaction: { paymentType: 'CUSTOMER_REFUND', status: 'COMPLETED' },
          refund: where,
        },
        select: {
          paymentMethod: true,
          amount: true,
          processedAt: true,
          paymentTransaction: { select: { amount: true } },
        },
      }),
      prisma.salesInvoice.aggregate({
        where: {
          companyId: actor.companyId,
          status: 'POSTED',
          ...(scopedBranches ? { branchId: { in: scopedBranches } } : {}),
          ...(filters.dateFrom || filters.dateTo
            ? {
                invoiceDate: {
                  ...(filters.dateFrom ? { gte: new Date(filters.dateFrom) } : {}),
                  ...(filters.dateTo ? { lte: new Date(filters.dateTo) } : {}),
                },
              }
            : {}),
        },
        _sum: { grandTotal: true },
      }),
    ])

    let todayDec = new Decimal(0)
    let monthDec = new Decimal(0)
    let settledDec = new Decimal(0)
    let pendingApprovals = 0
    let pendingInspections = 0
    let failedPayments = 0

    const branchMap = new Map<string, { branchName: string; count: number; amount: Decimal }>()
    const reasonMap = new Map<
      string,
      { reasonCode: string; reasonNameEn: string; reasonNameAr: string; count: number; amount: Decimal }
    >()
    const statusMap = new Map<string, { count: number; amount: Decimal }>()
    const methodMap = new Map<string, { count: number; amount: Decimal }>()

    for (const r of requests) {
      const amt = new Decimal(r.totalAmount.toString())
      if (r.status === 'PENDING_APPROVAL') pendingApprovals++
      if (
        r.requiresPhysicalReturn &&
        ['NOT_RECEIVED', 'RECEIVED', 'INSPECTION_PENDING', 'DISPOSITION_PENDING'].includes(
          r.inventoryStatus,
        ) &&
        !['CANCELLED', 'REJECTED', 'CLOSED'].includes(r.status)
      ) {
        pendingInspections++
      }
      if (r.paymentStatus === 'FAILED') failedPayments++

      const bKey = r.branchId.toString()
      const bEntry = branchMap.get(bKey) ?? {
        branchName: r.branch.name,
        count: 0,
        amount: new Decimal(0),
      }
      bEntry.count++
      bEntry.amount = bEntry.amount.plus(amt)
      branchMap.set(bKey, bEntry)

      const rKey = r.reason?.code ?? 'UNSPECIFIED'
      const rEntry = reasonMap.get(rKey) ?? {
        reasonCode: rKey,
        reasonNameEn: r.reason?.nameEn ?? 'Unspecified',
        reasonNameAr: r.reason?.nameAr ?? 'غير محدد',
        count: 0,
        amount: new Decimal(0),
      }
      rEntry.count++
      rEntry.amount = rEntry.amount.plus(amt)
      reasonMap.set(rKey, rEntry)

      const sEntry = statusMap.get(r.status) ?? { count: 0, amount: new Decimal(0) }
      sEntry.count++
      sEntry.amount = sEntry.amount.plus(amt)
      statusMap.set(r.status, sEntry)
    }

    for (const p of settledPayments) {
      const pAmt = new Decimal((p.paymentTransaction?.amount ?? p.amount).toString())
      settledDec = settledDec.plus(pAmt)
      if (p.processedAt && p.processedAt >= startOfToday) {
        todayDec = todayDec.plus(pAmt)
      }
      if (p.processedAt && p.processedAt >= startOfMonth) {
        monthDec = monthDec.plus(pAmt)
      }
      const mEntry = methodMap.get(p.paymentMethod) ?? { count: 0, amount: new Decimal(0) }
      mEntry.count++
      mEntry.amount = mEntry.amount.plus(pAmt)
      methodMap.set(p.paymentMethod, mEntry)
    }

    const totalSalesDec = new Decimal(salesAgg._sum.grandTotal?.toString() ?? '0')
    const refundRateDec = totalSalesDec.gt(0)
      ? settledDec.div(totalSalesDec).mul(100)
      : new Decimal(0)

    return {
      totalRefundsToday: todayDec.toFixed(4),
      totalRefundsMonth: monthDec.toFixed(4),
      totalSettledAmount: settledDec.toFixed(4),
      totalSalesVolume: totalSalesDec.toFixed(4),
      refundRatePercent: refundRateDec.toFixed(2),
      refundCount: requests.length,
      pendingApprovals,
      pendingInspections,
      failedPayments,
      byBranch: Array.from(branchMap.entries()).map(([branchId, v]) => ({
        branchId,
        branchName: v.branchName,
        count: v.count,
        amount: v.amount.toFixed(4),
      })),
      byMethod: Array.from(methodMap.entries()).map(([paymentMethod, v]) => ({
        paymentMethod,
        count: v.count,
        amount: v.amount.toFixed(4),
      })),
      byReason: Array.from(reasonMap.values()).map((v) => ({
        ...v,
        amount: v.amount.toFixed(4),
      })),
      byStatus: Array.from(statusMap.entries()).map(([status, v]) => ({
        status,
        count: v.count,
        amount: v.amount.toFixed(4),
      })),
    }
  }

  async getReport(
    actor: RefundActorContext,
    query: RefundReportQueryInput,
  ): Promise<RefundReportResultDTO> {
    await refundAuthorizationService.assertPermission(actor, 'refunds.reports.view', {
      branchId: query.branchId ? BigInt(query.branchId) : null,
      warehouseId: query.warehouseId ? BigInt(query.warehouseId) : null,
    })
    const scopeFilter = await this.resolveScopedBranchFilter(actor, query.branchId)
    const where = this.buildWhereClause(actor.companyId, scopeFilter, query)
    const scopedBranches = scopeFilter.branchIds

    const reportType = query.reportType ?? 'SUMMARY'

    const requests = await prisma.refundRequest.findMany({
      where,
      include: {
        branch: { select: { name: true, branchCode: true } },
        reason: { select: { code: true, nameEn: true, nameAr: true } },
        createdByEmployee: { select: { firstName: true, lastName: true, employeeNumber: true } },
        salesInvoice: { select: { invoiceNumber: true, grandTotal: true } },
        payments: {
          include: {
            paymentTransaction: { select: { amount: true, paymentNumber: true } },
          },
        },
        items: {
          include: {
            product: { select: { name: true, primarySku: true } },
            variant: { select: { variantName: true, sku: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    const settledOf = (r: (typeof requests)[number]) =>
      r.payments
        .filter((p) => p.status === 'REFUNDED' && p.paymentTransaction)
        .reduce((acc, p) => acc.plus(p.paymentTransaction!.amount.toString()), new Decimal(0))

    let rows: Array<Record<string, string | number | boolean | null>> = []
    let columns: Array<{ key: string; label: string }> = []

    const groupAndSum = (
      extractor: (r: (typeof requests)[number]) => { key: string; label: string },
    ) => {
      const map = new Map<
        string,
        { label: string; count: number; requested: Decimal; settled: Decimal }
      >()
      for (const r of requests) {
        const { key, label } = extractor(r)
        const entry = map.get(key) ?? {
          label,
          count: 0,
          requested: new Decimal(0),
          settled: new Decimal(0),
        }
        entry.count++
        entry.requested = entry.requested.plus(r.totalAmount.toString())
        entry.settled = entry.settled.plus(settledOf(r))
        map.set(key, entry)
      }
      return Array.from(map.entries()).map(([key, v]) => ({
        key,
        label: v.label,
        count: v.count,
        requestedAmount: v.requested.toFixed(4),
        settledAmount: v.settled.toFixed(4),
      }))
    }

    switch (reportType) {
      case 'BY_DATE':
        columns = [
          { key: 'label', label: 'Date' },
          { key: 'count', label: 'Requests' },
          { key: 'requestedAmount', label: 'Requested' },
          { key: 'settledAmount', label: 'Settled' },
        ]
        rows = groupAndSum((r) => {
          const d = r.createdAt.toISOString().slice(0, 10)
          return { key: d, label: d }
        })
        break

      case 'BY_BRANCH':
        columns = [
          { key: 'label', label: 'Branch' },
          { key: 'count', label: 'Requests' },
          { key: 'requestedAmount', label: 'Requested' },
          { key: 'settledAmount', label: 'Settled' },
        ]
        rows = groupAndSum((r) => ({
          key: r.branchId.toString(),
          label: `${r.branch.branchCode} - ${r.branch.name}`,
        }))
        break

      case 'BY_TERMINAL':
        columns = [
          { key: 'label', label: 'POS Terminal' },
          { key: 'count', label: 'Requests' },
          { key: 'requestedAmount', label: 'Requested' },
          { key: 'settledAmount', label: 'Settled' },
        ]
        rows = groupAndSum((r) => ({
          key: r.posTerminalId ?? 'NONE',
          label: r.posTerminalId ?? 'Back-Office / Non-Terminal',
        }))
        break

      case 'BY_EMPLOYEE':
        columns = [
          { key: 'label', label: 'Employee' },
          { key: 'count', label: 'Requests' },
          { key: 'requestedAmount', label: 'Requested' },
          { key: 'settledAmount', label: 'Settled' },
        ]
        rows = groupAndSum((r) => ({
          key: r.createdBy.toString(),
          label: `${r.createdByEmployee.firstName} ${r.createdByEmployee.lastName}`.trim(),
        }))
        break

      case 'BY_CHANNEL':
        columns = [
          { key: 'label', label: 'Sales Channel / Source' },
          { key: 'count', label: 'Requests' },
          { key: 'requestedAmount', label: 'Requested' },
          { key: 'settledAmount', label: 'Settled' },
        ]
        rows = groupAndSum((r) => ({
          key: r.salesChannelId ?? r.refundSource,
          label: r.salesChannelId ? `Channel ${r.salesChannelId}` : r.refundSource,
        }))
        break

      case 'BY_REASON':
        columns = [
          { key: 'label', label: 'Refund Reason' },
          { key: 'count', label: 'Requests' },
          { key: 'requestedAmount', label: 'Requested' },
          { key: 'settledAmount', label: 'Settled' },
        ]
        rows = groupAndSum((r) => ({
          key: r.reason?.code ?? 'UNSPECIFIED',
          label: r.reason?.nameEn ?? 'Unspecified Reason',
        }))
        break

      case 'BY_PAYMENT_METHOD': {
        columns = [
          { key: 'label', label: 'Payment Method' },
          { key: 'count', label: 'Transactions' },
          { key: 'requestedAmount', label: 'Requested' },
          { key: 'settledAmount', label: 'Settled (PaymentTx)' },
        ]
        const methodMap = new Map<string, { count: number; req: Decimal; settled: Decimal }>()
        for (const r of requests) {
          for (const p of r.payments) {
            const m = p.paymentMethod
            const entry = methodMap.get(m) ?? { count: 0, req: new Decimal(0), settled: new Decimal(0) }
            entry.count++
            entry.req = entry.req.plus(p.amount.toString())
            if (p.status === 'REFUNDED' && p.paymentTransaction) {
              entry.settled = entry.settled.plus(p.paymentTransaction.amount.toString())
            }
            methodMap.set(m, entry)
          }
        }
        rows = Array.from(methodMap.entries()).map(([m, v]) => ({
          key: m,
          label: m,
          count: v.count,
          requestedAmount: v.req.toFixed(4),
          settledAmount: v.settled.toFixed(4),
        }))
        break
      }

      case 'REFUND_RATE': {
        columns = [
          { key: 'label', label: 'Branch' },
          { key: 'count', label: 'Refund Count' },
          { key: 'salesTotal', label: 'Sales Total' },
          { key: 'settledAmount', label: 'Settled Refunds' },
          { key: 'ratePercent', label: 'Refund Rate %' },
        ]
        const branchGrouped = groupAndSum((r) => ({
          key: r.branchId.toString(),
          label: `${r.branch.branchCode} - ${r.branch.name}`,
        }))
        const salesByBranch = await prisma.salesInvoice.groupBy({
          by: ['branchId'],
          where: {
            companyId: actor.companyId,
            status: 'POSTED',
            ...(scopedBranches ? { branchId: { in: scopedBranches } } : {}),
          },
          _sum: { grandTotal: true },
        })
        const salesMap = new Map(
          salesByBranch.map((s) => [s.branchId.toString(), new Decimal(s._sum.grandTotal?.toString() ?? '0')]),
        )
        rows = branchGrouped.map((b) => {
          const sales = salesMap.get(b.key) ?? new Decimal(0)
          const settled = new Decimal(b.settledAmount)
          const pct = sales.gt(0) ? settled.div(sales).mul(100).toFixed(2) : '0.00'
          return {
            ...b,
            salesTotal: sales.toFixed(4),
            ratePercent: pct,
          }
        })
        break
      }

      case 'BY_PRODUCT_VARIANT': {
        columns = [
          { key: 'sku', label: 'SKU' },
          { key: 'label', label: 'Product / Variant' },
          { key: 'quantity', label: 'Returned Qty' },
          { key: 'requestedAmount', label: 'Refund Value' },
        ]
        const prodMap = new Map<string, { sku: string; label: string; qty: Decimal; amt: Decimal }>()
        for (const r of requests) {
          for (const it of r.items) {
            const k = it.variantId ? `V-${it.variantId.toString()}` : `P-${it.productId.toString()}`
            const entry = prodMap.get(k) ?? {
              sku: it.variant?.sku ?? it.product.primarySku ?? '',
              label: `${it.product.name}${it.variant?.variantName ? ` (${it.variant.variantName})` : ''}`,
              qty: new Decimal(0),
              amt: new Decimal(0),
            }
            entry.qty = entry.qty.plus(it.quantity.toString())
            entry.amt = entry.amt.plus(it.refundAmount.toString())
            prodMap.set(k, entry)
          }
        }
        rows = Array.from(prodMap.entries()).map(([k, v]) => ({
          key: k,
          sku: v.sku,
          label: v.label,
          quantity: v.qty.toFixed(4),
          requestedAmount: v.amt.toFixed(4),
          settledAmount: v.amt.toFixed(4),
        }))
        break
      }

      case 'DAMAGED_DEFECTIVE':
        columns = [
          { key: 'refundNumber', label: 'Refund #' },
          { key: 'product', label: 'Product' },
          { key: 'condition', label: 'Condition' },
          { key: 'quantity', label: 'Qty' },
          { key: 'requestedAmount', label: 'Amount' },
        ]
        rows = requests.flatMap((r) =>
          r.items
            .filter((it) => ['DAMAGED', 'DEFECTIVE', 'EXPIRED', 'MISSING_PARTS'].includes(it.condition))
            .map((it) => ({
              key: `${r.id.toString()}-${it.id.toString()}`,
              refundNumber: r.refundNumber,
              product: it.product.name,
              condition: it.condition,
              quantity: it.quantity.toString(),
              requestedAmount: it.refundAmount.toString(),
              settledAmount: settledOf(r).toFixed(4),
            })),
        )
        break

      case 'PENDING_RETURNS':
        columns = [
          { key: 'refundNumber', label: 'Refund #' },
          { key: 'status', label: 'Workflow Status' },
          { key: 'inventoryStatus', label: 'Inventory Status' },
          { key: 'requestedAmount', label: 'Amount' },
        ]
        rows = requests
          .filter(
            (r) =>
              r.requiresPhysicalReturn &&
              r.inventoryStatus !== 'PROCESSED' &&
              !['CANCELLED', 'REJECTED', 'CLOSED'].includes(r.status),
          )
          .map((r) => ({
            key: r.id.toString(),
            refundNumber: r.refundNumber,
            status: r.status,
            inventoryStatus: r.inventoryStatus,
            requestedAmount: r.totalAmount.toString(),
            settledAmount: settledOf(r).toFixed(4),
          }))
        break

      case 'PENDING_APPROVALS':
        columns = [
          { key: 'refundNumber', label: 'Refund #' },
          { key: 'branch', label: 'Branch' },
          { key: 'refundType', label: 'Type' },
          { key: 'requestedAmount', label: 'Amount' },
        ]
        rows = requests
          .filter((r) => r.status === 'PENDING_APPROVAL')
          .map((r) => ({
            key: r.id.toString(),
            refundNumber: r.refundNumber,
            branch: r.branch.name,
            refundType: r.refundType,
            requestedAmount: r.totalAmount.toString(),
            settledAmount: '0.0000',
          }))
        break

      case 'FAILED_PAYMENTS':
        columns = [
          { key: 'refundNumber', label: 'Refund #' },
          { key: 'paymentMethod', label: 'Method' },
          { key: 'requestedAmount', label: 'Failed Amount' },
          { key: 'reference', label: 'External Ref' },
        ]
        rows = requests.flatMap((r) =>
          r.payments
            .filter((p) => p.status === 'FAILED')
            .map((p) => ({
              key: p.id.toString(),
              refundNumber: r.refundNumber,
              paymentMethod: p.paymentMethod,
              requestedAmount: p.amount.toString(),
              settledAmount: '0.0000',
              reference: p.externalReference ?? null,
            })),
        )
        break

      case 'WITHOUT_PHYSICAL_RETURN':
        columns = [
          { key: 'refundNumber', label: 'Refund #' },
          { key: 'refundType', label: 'Type' },
          { key: 'status', label: 'Status' },
          { key: 'requestedAmount', label: 'Requested' },
          { key: 'settledAmount', label: 'Settled' },
        ]
        rows = requests
          .filter((r) => !r.requiresPhysicalReturn || r.refundType === 'REFUND_WITHOUT_RETURN')
          .map((r) => ({
            key: r.id.toString(),
            refundNumber: r.refundNumber,
            refundType: r.refundType,
            status: r.status,
            requestedAmount: r.totalAmount.toString(),
            settledAmount: settledOf(r).toFixed(4),
          }))
        break

      case 'BY_INVOICE':
        columns = [
          { key: 'invoiceNumber', label: 'Invoice #' },
          { key: 'refundNumber', label: 'Refund #' },
          { key: 'status', label: 'Status' },
          { key: 'requestedAmount', label: 'Refunded' },
          { key: 'settledAmount', label: 'Settled' },
        ]
        rows = requests.map((r) => ({
          key: r.id.toString(),
          invoiceNumber: r.salesInvoice?.invoiceNumber ?? 'WITHOUT_INVOICE',
          refundNumber: r.refundNumber,
          status: r.status,
          requestedAmount: r.totalAmount.toString(),
          settledAmount: settledOf(r).toFixed(4),
        }))
        break

      case 'SUMMARY':
      default:
        columns = [
          { key: 'label', label: 'Status' },
          { key: 'count', label: 'Count' },
          { key: 'requestedAmount', label: 'Requested' },
          { key: 'settledAmount', label: 'Settled' },
        ]
        rows = groupAndSum((r) => ({ key: r.status, label: r.status }))
        break
    }

    const totalReq = rows.reduce(
      (acc, r) => acc.plus(String(r.requestedAmount ?? '0')),
      new Decimal(0),
    )
    const totalSet = rows.reduce(
      (acc, r) => acc.plus(String(r.settledAmount ?? '0')),
      new Decimal(0),
    )

    return {
      reportType,
      columns,
      rows,
      totals: {
        rowCount: rows.length,
        requestedAmount: totalReq.toFixed(4),
        settledAmount: totalSet.toFixed(4),
      },
      generatedAt: new Date().toISOString(),
    }
  }
}

export const refundReportingService = new RefundReportingService()
