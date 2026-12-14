import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId/expire')({
  server: {
    handlers: {
      POST: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionManagementService } = await import('@/modules/promotions/services/promotion-management.service')
          const ctx = await requireAuthorizedPromotionContext('promotions.promotion.expire', request)
          const result = await promotionManagementService.expirePromotion(
            ctx.companyId.toString(),
            params.promotionId,
            ctx.employeeId > 0n ? ctx.employeeId.toString() : null,
            body.reason ?? null
          )
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

