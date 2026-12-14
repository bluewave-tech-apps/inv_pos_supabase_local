import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId/archive')({
  server: {
    handlers: {
      POST: async ({ params, request }) => {
        try {
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionManagementService } = await import('@/modules/promotions/services/promotion-management.service')
          const ctx = await requireAuthorizedPromotionContext('promotions.promotion.archive', request)
          const result = await promotionManagementService.archivePromotion(
            ctx.companyId.toString(),
            params.promotionId,
            ctx.employeeId > 0n ? ctx.employeeId.toString() : null
          )
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

