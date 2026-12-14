import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId/clone')({
  server: {
    handlers: {
      POST: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionManagementService } = await import('@/modules/promotions/services/promotion-management.service')
          const ctx = await requireAuthorizedPromotionContext('promotions.promotion.clone', request)
          const result = await promotionManagementService.clonePromotion({
            companyId: ctx.companyId.toString(),
            sourcePromotionId: params.promotionId,
            newCode: String(body.newCode ?? ''),
            newName: String(body.newName ?? ''),
            actorEmployeeId: ctx.employeeId > 0n ? ctx.employeeId.toString() : null,
          })
          return jsonOk(result, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

