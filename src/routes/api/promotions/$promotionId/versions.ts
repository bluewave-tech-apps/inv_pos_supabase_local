import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId/versions')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        try {
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionVersioningService } = await import(
            '@/modules/promotions/services/promotion-versioning.service'
          )
          const ctx = await requireAuthorizedPromotionContext('promotions.promotion.view', request)
          const versions = await promotionVersioningService.listVersions(
            ctx.companyId.toString(),
            params.promotionId
          )
          return jsonOk({ items: versions })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionVersioningService } = await import(
            '@/modules/promotions/services/promotion-versioning.service'
          )
          const ctx = await requireAuthorizedPromotionContext('promotions.promotion.version', request)
          const version = await promotionVersioningService.createNewVersion({
            companyId: ctx.companyId.toString(),
            promotionId: params.promotionId,
            sourceVersionId: body.sourceVersionId ?? null,
            notes: body.notes ?? null,
            actorEmployeeId: ctx.employeeId > 0n ? ctx.employeeId.toString() : null,
          })
          return jsonOk(version, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

