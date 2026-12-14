import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId/publish')({
  server: {
    handlers: {
      POST: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionApprovalService } = await import('@/modules/promotions/services/promotion-approval.service')
          const ctx = await requireAuthorizedPromotionContext('promotions.promotion.publish', request)
          const result = await promotionApprovalService.publishVersion({
            companyId: ctx.companyId.toString(),
            promotionId: params.promotionId,
            versionId: String(body.versionId ?? ''),
            actorEmployeeId: ctx.employeeId > 0n ? ctx.employeeId.toString() : null,
          })
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

