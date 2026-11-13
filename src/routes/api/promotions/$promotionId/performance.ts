import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId/performance')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        try {
          const url = new URL(request.url)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { promotionReportsService } = await import(
            '@/modules/promotions/services/promotion-reports.service'
          )
          const ctx = await getTenantContext()
          const res = await promotionReportsService.getPromotionPerformance({
            companyId: url.searchParams.get('companyId') ?? ctx.companyId.toString(),
            promotionId: params.promotionId,
            actorEmployeeId: ctx.employeeId?.toString() ?? null,
          })
          return jsonOk(res)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

