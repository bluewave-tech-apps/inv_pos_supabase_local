import { createFileRoute } from '@tanstack/react-router'
import { RefundReportQuerySchema } from '@/modules/refunds/schemas/refund.schema'
import { jsonError, jsonOk } from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/reports/summary')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const rawQuery = Object.fromEntries(url.searchParams.entries())
          const parsed = RefundReportQuerySchema.parse(rawQuery)
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundReportingService } = await import(
            '@/modules/refunds/services/refund-reporting.service'
          )
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.reports.view',
            branchId: parsed.branchId,
          })
          const [summary, report] = await Promise.all([
            refundReportingService.getDashboardSummary(ctx.actor, parsed),
            refundReportingService.getReport(ctx.actor, parsed),
          ])
          return jsonOk({ summary, report })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})
