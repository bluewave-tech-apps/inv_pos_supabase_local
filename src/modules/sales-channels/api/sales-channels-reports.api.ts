/**
 * TanStack Start Server Functions: Omnichannel Reports, Sync Health & Audit Logs (T057)
 * Feature: 015-sales-channels-management
 */

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { ListChannelAuditLogsQueryContractSchema } from '../schemas/sales-channels-core.schema'

export const ReportQuerySchema = z.object({
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  salesChannelId: z.string().uuid().optional().nullable(),
  branchId: z.string().optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  groupBy: z.enum(['CHANNEL', 'DAY', 'PRODUCT', 'BRANCH', 'WAREHOUSE']).optional().default('CHANNEL'),
  limit: z.number().int().min(1).max(100).optional().default(10),
})

export const ExportReportSchema = z.object({
  reportType: z.enum(['SALES_SUMMARY', 'TOP_PRODUCTS', 'PROFITABILITY', 'SYNC_HEALTH', 'AUDIT_LOGS']),
  format: z.enum(['csv', 'json']).optional().default('csv'),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  salesChannelId: z.string().uuid().optional().nullable(),
  branchId: z.string().optional().nullable(),
  warehouseId: z.string().optional().nullable(),
  groupBy: z.enum(['CHANNEL', 'DAY', 'PRODUCT', 'BRANCH', 'WAREHOUSE']).optional().default('CHANNEL'),
})

export const getSalesChannelDashboardKPIsServerFn = createServerFn({ method: 'GET' })
  .validator((d: unknown) => ReportQuerySchema.partial().parse(d ?? {}))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelReportsService } = await import(
      '../services/sales-channel-reports.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.view',
      branchId: data.branchId ?? null,
      warehouseId: data.warehouseId ?? null,
    })

    return salesChannelReportsService.getDashboardKPIs(ctx.companyId, {
      ...data,
      allowedScope: ctx.scope,
    })
  })

export const getSalesChannelPerformanceReportServerFn = createServerFn({ method: 'GET' })
  .validator((d: unknown) => ReportQuerySchema.parse(d ?? {}))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelReportsService } = await import(
      '../services/sales-channel-reports.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.reports.view',
      salesChannelId: data.salesChannelId ?? null,
      branchId: data.branchId ?? null,
      warehouseId: data.warehouseId ?? null,
    })

    return salesChannelReportsService.getChannelPerformanceReport(ctx.companyId, {
      ...data,
      allowedScope: ctx.scope,
    })
  })

export const getSalesChannelTopProductsServerFn = createServerFn({ method: 'GET' })
  .validator((d: unknown) => ReportQuerySchema.parse(d ?? {}))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelReportsService } = await import(
      '../services/sales-channel-reports.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.reports.view',
      salesChannelId: data.salesChannelId ?? null,
      branchId: data.branchId ?? null,
      warehouseId: data.warehouseId ?? null,
    })

    return salesChannelReportsService.getTopProducts(ctx.companyId, {
      ...data,
      allowedScope: ctx.scope,
    })
  })

export const getSalesChannelProfitabilityReportServerFn = createServerFn({ method: 'GET' })
  .validator((d: unknown) => ReportQuerySchema.parse(d ?? {}))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelReportsService } = await import(
      '../services/sales-channel-reports.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.reports.view',
      salesChannelId: data.salesChannelId ?? null,
    })

    return salesChannelReportsService.getProfitabilityReport(ctx.companyId, {
      ...data,
      allowedScope: ctx.scope,
    })
  })

export const getSalesChannelSyncHealthReportServerFn = createServerFn({ method: 'GET' })
  .validator((d: unknown) =>
    z.object({ salesChannelId: z.string().uuid().optional().nullable() }).parse(d ?? {})
  )
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelReportsService } = await import(
      '../services/sales-channel-reports.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.integrations.logs.view',
      salesChannelId: data.salesChannelId ?? null,
    })

    return salesChannelReportsService.getIntegrationSyncHealth(ctx.companyId, data)
  })

export const exportSalesChannelReportServerFn = createServerFn({ method: 'POST' })
  .validator((d: unknown) => ExportReportSchema.parse(d))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelReportsService } = await import(
      '../services/sales-channel-reports.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.reports.export',
      salesChannelId: data.salesChannelId ?? null,
      branchId: data.branchId ?? null,
      warehouseId: data.warehouseId ?? null,
    })

    return salesChannelReportsService.exportReport(ctx.companyId, {
      ...data,
      allowedScope: ctx.scope,
    })
  })

export const getSalesChannelAuditLogsServerFn = createServerFn({ method: 'GET' })
  .validator((d: unknown) => ListChannelAuditLogsQueryContractSchema.parse(d ?? {}))
  .handler(async ({ data }) => {
    const { requireAuthorizedSalesChannelContext } = await import(
      '../utils/sales-channel-request-guard.server'
    )
    const { salesChannelAuditService } = await import(
      '../services/sales-channel-audit.service'
    )

    const ctx = await requireAuthorizedSalesChannelContext({
      requiredPermission: 'sales_channels.audit_logs.view',
      salesChannelId: data.channelId ?? null,
    })

    return salesChannelAuditService.queryLogs(ctx.companyId, data, ctx.scope)
  })

