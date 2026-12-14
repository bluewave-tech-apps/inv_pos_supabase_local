import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        try {
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionManagementService } = await import(
            '@/modules/promotions/services/promotion-management.service'
          )
          const ctx = await requireAuthorizedPromotionContext('promotions.promotion.view', request)
          const detail = await promotionManagementService.getPromotionDetail(
            ctx.companyId.toString(),
            params.promotionId
          )
          return jsonOk(detail)
        } catch (err) {
          return jsonError(err)
        }
      },
      PATCH: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionManagementService } = await import(
            '@/modules/promotions/services/promotion-management.service'
          )
          const ctx = await requireAuthorizedPromotionContext('promotions.promotion.update', request)
          const updated = await promotionManagementService.updatePromotionDraft({
            ...(body as any),
            companyId: ctx.companyId.toString(),
            promotionId: params.promotionId,
            actorEmployeeId: ctx.employeeId > 0n ? ctx.employeeId.toString() : null,
          })
          return jsonOk(updated)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

