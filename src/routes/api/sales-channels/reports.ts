import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute('/api/sales-channels/reports')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelReportsService } = await import(
            '@/modules/sales-channels/services/sales-channel-reports.service'
          )

          const exportFormat = url.searchParams.get('export') // 'csv' | 'json' | null
          const reportType = (url.searchParams.get('reportType') ?? 'SALES_SUMMARY') as
            | 'SALES_SUMMARY'
            | 'TOP_PRODUCTS'
            | 'PROFITABILITY'
            | 'SYNC_HEALTH'
            | 'AUDIT_LOGS'

          const requiredPerm =
            exportFormat
              ? 'sales_channels.reports.export'
              : 'sales_channels.reports.view'

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: requiredPerm,
            branchId: url.searchParams.get('branchId') ?? null,
            warehouseId: url.searchParams.get('warehouseId') ?? null,
          })

          const filter = {
            fromDate: url.searchParams.get('fromDate') ?? undefined,
            toDate: url.searchParams.get('toDate') ?? undefined,
            salesChannelId: url.searchParams.get('channelId') ?? undefined,
            branchId: url.searchParams.get('branchId') ?? undefined,
            warehouseId: url.searchParams.get('warehouseId') ?? undefined,
            groupBy: (url.searchParams.get('groupBy') as any) ?? 'CHANNEL',
            allowedScope: ctx.scope,
          }

          if (exportFormat === 'csv' || exportFormat === 'json') {
            const result = await salesChannelReportsService.exportReport(ctx.companyId, {
              reportType,
              format: exportFormat,
              ...filter,
            })
            return new Response(result.content, {
              status: 200,
              headers: {
                'Content-Type': result.mimeType,
                'Content-Disposition': `attachment; filename="${result.filename}"`,
              },
            })
          }

          if (reportType === 'TOP_PRODUCTS') {
            const data = await salesChannelReportsService.getTopProducts(ctx.companyId, filter)
            return jsonOk({ items: data })
          }

          if (reportType === 'PROFITABILITY') {
            const data = await salesChannelReportsService.getProfitabilityReport(ctx.companyId, filter)
            return jsonOk({ items: data })
          }

          if (reportType === 'SYNC_HEALTH') {
            const data = await salesChannelReportsService.getIntegrationSyncHealth(ctx.companyId, filter)
            return jsonOk({ items: data })
          }

          // Default: Sales summary
          const data = await salesChannelReportsService.getChannelPerformanceReport(ctx.companyId, filter)
          return jsonOk(data)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})
