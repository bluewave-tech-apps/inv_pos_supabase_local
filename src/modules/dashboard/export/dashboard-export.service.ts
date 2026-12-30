/**
 * Audited Dashboard Export Engine Service (Sync <= 10,000 rows, Async > 10,000,
 * PDF 422 UNSUPPORTED_FORMAT, Column RBAC Redaction, Security Audit Logging)
 * Feature: 021-company-dashboard-api (T162)
 * @module modules/dashboard/export/dashboard-export.service
 */

import { prisma } from '@/lib/db/prisma'
import { logSecurityEvent } from '@/modules/rbac/services/audit.server'
import {
  DashboardForbiddenError,
  DashboardNotFoundError,
  DashboardUnsupportedFormatError,
} from '../utils/dashboard-errors'
import { dashboardCurrencyService } from '../services/dashboard-currency.service'
import { dashboardInventoryService } from '../services/dashboard-inventory.service'
import { dashboardProductsService } from '../services/dashboard-products.service'
import { dashboardPurchasingService } from '../services/dashboard-purchasing.service'
import { dashboardReceivingService } from '../services/dashboard-receiving.service'
import { dashboardPosService } from '../services/dashboard-pos.service'
import { dashboardShiftsService } from '../services/dashboard-shifts.service'
import { dashboardStockCountService } from '../services/dashboard-stock-count.service'
import { dashboardTransfersService } from '../services/dashboard-transfers.service'
import { dashboardAnalyticsService } from '../services/dashboard-analytics.service'
import { withDashboardRlsContext } from '../security/rls-context.server'
import { formatRowsToCsv } from './csv-formatter'
import { formatRowsToXlsx } from './xlsx-formatter'
import {
  DashboardExportDatasetSchema,
  EXPORT_DATASET_REGISTRY,
  type DashboardExportBody,
  type DashboardExportDataset,
  type ExportColumnDefinition,
} from '../schemas/dashboard-export.schema'
import type { DashboardRequestContext } from '../types/dashboard.types'

export const SYNC_EXPORT_ROW_LIMIT = 10_000

export type ExportRequestOutcome =
  | {
      kind: 'sync'
      fileName: string
      mimeType: string
      body: string | Buffer
      rowCount: number
    }
  | {
      kind: 'async'
      jobId: string
      status: string
      rowCount: number
      statusUrl: string
      downloadUrl: string
    }

function assertDatasetPermissions(
  ctx: DashboardRequestContext,
  dataset: DashboardExportDataset,
): void {
  const spec = EXPORT_DATASET_REGISTRY[dataset]
  for (const perm of spec.requiredPermissions) {
    if (!ctx.hasPermission(perm)) {
      throw new DashboardForbiddenError(
        `Missing required permission for export dataset "${dataset}": ${perm}`,
      )
    }
  }
}

function resolveAllowedColumns(
  ctx: DashboardRequestContext,
  dataset: DashboardExportDataset,
  requestedColumns?: string[],
): ExportColumnDefinition[] {
  const spec = EXPORT_DATASET_REGISTRY[dataset]
  const permitted = spec.columns.filter(
    (c) => !c.requiredPermission || ctx.hasPermission(c.requiredPermission),
  )

  if (!requestedColumns || requestedColumns.length === 0) {
    return permitted
  }

  const requestedSet = new Set(requestedColumns)
  const filtered = permitted.filter((c) => requestedSet.has(c.key))
  return filtered.length > 0 ? filtered : permitted
}

function buildExportContext(
  ctx: DashboardRequestContext,
  filters?: DashboardExportBody['filters'],
): DashboardRequestContext {
  const branchId =
    filters?.branch_id !== undefined
      ? BigInt(filters.branch_id)
      : ctx.requestedFilters.branchId
  const warehouseId =
    filters?.warehouse_id !== undefined
      ? BigInt(filters.warehouse_id)
      : ctx.requestedFilters.warehouseId

  return {
    ...ctx,
    requestedFilters: {
      branchId,
      warehouseId,
      dateFrom: filters?.date_from ?? ctx.requestedFilters.dateFrom,
      dateTo: filters?.date_to ?? ctx.requestedFilters.dateTo,
      search: filters?.search ?? ctx.requestedFilters.search,
      status: filters?.status ?? ctx.requestedFilters.status,
      page: 1,
      pageSize: SYNC_EXPORT_ROW_LIMIT + 1,
      sortBy: ctx.requestedFilters.sortBy,
      sortOrder: ctx.requestedFilters.sortOrder,
    },
  }
}

async function fetchDatasetRows(
  exportCtx: DashboardRequestContext,
  dataset: DashboardExportDataset,
): Promise<Array<Record<string, unknown>>> {
  switch (dataset) {
    case 'inventory_balances': {
      const res = await dashboardInventoryService.getBalances(exportCtx, 'ALL')
      return res.items as unknown as Array<Record<string, unknown>>
    }
    case 'inventory_low_stock': {
      const res = await dashboardInventoryService.getBalances(exportCtx, 'LOW_STOCK')
      return res.items as unknown as Array<Record<string, unknown>>
    }
    case 'inventory_out_of_stock': {
      const res = await dashboardInventoryService.getBalances(exportCtx, 'OUT_OF_STOCK')
      return res.items as unknown as Array<Record<string, unknown>>
    }
    case 'inventory_valuation': {
      const res = await dashboardInventoryService.getBalances(exportCtx, 'VALUATION')
      return res.items as unknown as Array<Record<string, unknown>>
    }
    case 'inventory_movements': {
      const res = await dashboardInventoryService.getMovements(exportCtx)
      return res.items as Array<Record<string, unknown>>
    }
    case 'products_status': {
      const rows = await dashboardProductsService.getStatuses(exportCtx)
      return (Array.isArray(rows) ? rows : []) as Array<Record<string, unknown>>
    }
    case 'products_movement': {
      const res = await dashboardProductsService.getMovementRanking(
        exportCtx,
        'TOP_MOVING',
        30,
      )
      return res.items as Array<Record<string, unknown>>
    }
    case 'purchasing_orders': {
      const res = await dashboardPurchasingService.listOrders(exportCtx, 'ALL')
      return res.items as Array<Record<string, unknown>>
    }
    case 'receiving_history': {
      const res = await dashboardReceivingService.getHistory(exportCtx)
      return res.items as Array<Record<string, unknown>>
    }
    case 'receiving_discrepancies': {
      const res = await dashboardReceivingService.getDiscrepancies(exportCtx)
      return res.items as Array<Record<string, unknown>>
    }
    case 'pos_register_sessions': {
      const res = await dashboardPosService.listRegisterSessions(exportCtx, 'ALL')
      return res.items as unknown as Array<Record<string, unknown>>
    }
    case 'pos_cash_variances': {
      const res = await dashboardPosService.listRegisterSessions(
        exportCtx,
        'CASH_VARIANCES',
      )
      return res.items as unknown as Array<Record<string, unknown>>
    }
    case 'shifts_reconciliation': {
      const res = await dashboardShiftsService.getReconciliation(exportCtx)
      return res.items as Array<Record<string, unknown>>
    }
    case 'stock_count_variances': {
      const res = await dashboardStockCountService.getVariances(exportCtx)
      return res.items as Array<Record<string, unknown>>
    }
    case 'transfers_history': {
      const res = await dashboardTransfersService.listTransfers(exportCtx, 'HISTORY')
      return res.items as Array<Record<string, unknown>>
    }
    case 'analytics_sales_by_branch': {
      const res = await dashboardAnalyticsService.getSalesByBranch(exportCtx)
      return res.branches as Array<Record<string, unknown>>
    }
    case 'analytics_inventory_valuation': {
      const res = await dashboardAnalyticsService.getInventoryValuation(exportCtx, 'day')
      return res.series as Array<Record<string, unknown>>
    }
  }
}

export class DashboardExportService {
  async createExport(
    ctx: DashboardRequestContext,
    input: DashboardExportBody,
  ): Promise<ExportRequestOutcome> {
    assertDatasetPermissions(ctx, input.dataset)

    if (input.format === 'pdf') {
      throw new DashboardUnsupportedFormatError('pdf')
    }

    const spec = EXPORT_DATASET_REGISTRY[input.dataset]
    const allowedColumns = resolveAllowedColumns(ctx, input.dataset, input.columns)
    const exportCtx = buildExportContext(ctx, input.filters)

    const [rows, baseCurrency] = await Promise.all([
      fetchDatasetRows(exportCtx, input.dataset),
      dashboardCurrencyService.getCompanyBaseCurrency(BigInt(ctx.auth.companyId)),
    ])

    const generatedAt = new Date().toISOString()
    const filtersSummary = JSON.stringify({
      branch_id: exportCtx.requestedFilters.branchId?.toString() ?? null,
      warehouse_id: exportCtx.requestedFilters.warehouseId?.toString() ?? null,
      date_from: exportCtx.requestedFilters.dateFrom,
      date_to: exportCtx.requestedFilters.dateTo,
      status: exportCtx.requestedFilters.status,
      search: exportCtx.requestedFilters.search,
    })

    const fileName = `${input.dataset}-${generatedAt.slice(0, 10)}.${input.format}`
    const mimeType =
      input.format === 'csv'
        ? 'text/csv; charset=utf-8'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

    const payloadBody =
      input.format === 'csv'
        ? formatRowsToCsv(allowedColumns, rows)
        : await formatRowsToXlsx(allowedColumns, rows, {
            title: spec.title,
            dataset: input.dataset,
            generatedAt,
            currencyCode: baseCurrency.currencyCode,
            filtersSummary,
          })

    const useAsync = Boolean(input.forceAsync) || rows.length > SYNC_EXPORT_ROW_LIMIT

    if (useAsync) {
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000)
      const job = await withDashboardRlsContext(ctx.auth.authUserId, async (tx) =>
        tx.dashboardExportJob.create({
          data: {
            companyId: BigInt(ctx.auth.companyId),
            requestedByEmployeeId: BigInt(ctx.auth.employeeId),
            dataset: input.dataset,
            format: input.format,
            filtersJson: JSON.parse(filtersSummary),
            allowedColumns: allowedColumns.map((c) => c.key),
            status: 'COMPLETED',
            rowCount: rows.length,
            contentText: typeof payloadBody === 'string' ? payloadBody : null,
            contentBase64: Buffer.isBuffer(payloadBody)
              ? payloadBody.toString('base64')
              : null,
            fileName,
            mimeType,
            expiresAt,
            completedAt: new Date(),
          },
          select: { id: true, status: true },
        }),
      )

      await logSecurityEvent({
        actorAuthId: ctx.auth.authUserId,
        actorEmployeeId: ctx.auth.employeeId,
        eventType: 'DASHBOARD_EXPORT_REQUESTED',
        targetEntityType: 'DASHBOARD_EXPORT',
        targetEntityId: job.id,
        newValues: {
          dataset: input.dataset,
          format: input.format,
          mode: 'async',
          rowCount: rows.length,
          columns: allowedColumns.map((c) => c.key),
        },
        reason: `Async dashboard export queued: ${input.dataset}`,
      })

      return {
        kind: 'async',
        jobId: job.id,
        status: job.status,
        rowCount: rows.length,
        statusUrl: `/api/dashboard/export/${job.id}/status`,
        downloadUrl: `/api/dashboard/export/${job.id}/download`,
      }
    }

    await logSecurityEvent({
      actorAuthId: ctx.auth.authUserId,
      actorEmployeeId: ctx.auth.employeeId,
      eventType: 'DASHBOARD_EXPORT_REQUESTED',
      targetEntityType: 'DASHBOARD_EXPORT',
      targetEntityId: `${input.dataset}:${generatedAt}`,
      newValues: {
        dataset: input.dataset,
        format: input.format,
        mode: 'sync',
        rowCount: rows.length,
        columns: allowedColumns.map((c) => c.key),
      },
      reason: `Sync dashboard export generated: ${input.dataset}`,
    })

    return {
      kind: 'sync',
      fileName,
      mimeType,
      body: payloadBody,
      rowCount: rows.length,
    }
  }

  async getExportStatus(ctx: DashboardRequestContext, exportId: string) {
    const job = await prisma.dashboardExportJob.findUnique({
      where: { id: exportId },
      select: {
        id: true,
        companyId: true,
        requestedByEmployeeId: true,
        dataset: true,
        format: true,
        status: true,
        rowCount: true,
        fileName: true,
        errorMessage: true,
        expiresAt: true,
        createdAt: true,
        completedAt: true,
      },
    })

    if (!job || job.companyId !== BigInt(ctx.auth.companyId)) {
      throw new DashboardNotFoundError(`Export job ${exportId} not found`)
    }

    if (job.requestedByEmployeeId !== BigInt(ctx.auth.employeeId)) {
      throw new DashboardForbiddenError(
        'Export jobs may only be inspected by the requesting employee',
      )
    }

    return {
      exportId: job.id,
      dataset: job.dataset,
      format: job.format,
      status: job.status,
      rowCount: job.rowCount,
      fileName: job.fileName,
      errorMessage: job.errorMessage,
      expiresAt: job.expiresAt?.toISOString() ?? null,
      createdAt: job.createdAt.toISOString(),
      completedAt: job.completedAt?.toISOString() ?? null,
    }
  }

  async downloadExport(ctx: DashboardRequestContext, exportId: string) {
    const job = await prisma.dashboardExportJob.findUnique({
      where: { id: exportId },
    })

    if (!job || job.companyId !== BigInt(ctx.auth.companyId)) {
      throw new DashboardNotFoundError(`Export job ${exportId} not found`)
    }

    if (job.requestedByEmployeeId !== BigInt(ctx.auth.employeeId)) {
      throw new DashboardForbiddenError(
        'Export jobs may only be downloaded by the requesting employee',
      )
    }

    const parsedDataset = DashboardExportDatasetSchema.parse(job.dataset)
    assertDatasetPermissions(ctx, parsedDataset)

    await logSecurityEvent({
      actorAuthId: ctx.auth.authUserId,
      actorEmployeeId: ctx.auth.employeeId,
      eventType: 'DASHBOARD_EXPORT_DOWNLOADED',
      targetEntityType: 'DASHBOARD_EXPORT',
      targetEntityId: job.id,
      newValues: {
        dataset: job.dataset,
        format: job.format,
        rowCount: job.rowCount,
      },
      reason: `Dashboard export downloaded: ${job.id}`,
    })

    const body =
      job.contentBase64 !== null
        ? Buffer.from(job.contentBase64, 'base64')
        : (job.contentText ?? '')

    return {
      fileName: job.fileName ?? `${job.dataset}.${job.format}`,
      mimeType:
        job.mimeType ??
        (job.format === 'csv'
          ? 'text/csv; charset=utf-8'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
      body,
    }
  }
}

export const dashboardExportService = new DashboardExportService()
