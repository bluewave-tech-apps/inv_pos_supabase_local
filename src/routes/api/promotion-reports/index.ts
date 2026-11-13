import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotion-reports/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { promotionReportsService } = await import(
            '@/modules/promotions/services/promotion-reports.service'
          )
          const ctx = await getTenantContext()
          const companyId = url.searchParams.get('companyId') ?? ctx.companyId.toString()
          const reportType = (url.searchParams.get('reportType') ?? 'PROMOTION_PERFORMANCE') as any
          const format = url.searchParams.get('format')

          const report = await promotionReportsService.runReport({
            companyId,
            reportType,
            fromDate: url.searchParams.get('fromDate') ?? undefined,
            toDate: url.searchParams.get('toDate') ?? undefined,
            branchId: url.searchParams.get('branchId') ?? undefined,
            promotionId: url.searchParams.get('promotionId') ?? undefined,
            actorEmployeeId: ctx.employeeId?.toString() ?? null,
          })

          if (format === 'csv') {
            const csv = promotionReportsService.exportToCsv(report)
            return new Response(csv, {
              status: 200,
              headers: {
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': `attachment; filename="promotion-report-${reportType.toLowerCase()}.csv"`,
              },
            })
          }

          return jsonOk(report)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

