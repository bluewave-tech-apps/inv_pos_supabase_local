import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId/performance')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        try {
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionReportsService } = await import(
            '@/modules/promotions/services/promotion-reports.service'
          )
          const ctx = await requireAuthorizedPromotionContext(
            ['promotions.promotion.view', 'promotions.reports.view'],
            request
          )
          const res = await promotionReportsService.getPromotionPerformance({
            companyId: ctx.companyId.toString(),
            promotionId: params.promotionId,
            actorEmployeeId: ctx.employeeId > 0n ? ctx.employeeId.toString() : null,
          })
          return jsonOk(res)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

