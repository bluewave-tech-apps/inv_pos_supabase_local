import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/coupon-campaigns/$campaignId/generate')({
  server: {
    handlers: {
      POST: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { couponCampaignService } = await import('@/modules/promotions/services/coupon-campaign.service')
          const ctx = await requireAuthorizedPromotionContext('promotions.coupon.generate', request)
          const res = await couponCampaignService.generateBulkCodes({
            companyId: ctx.companyId.toString(),
            campaignId: params.campaignId,
            count: Number(body.count ?? 10),
            explicitCodes: body.explicitCodes,
            actorEmployeeId: ctx.employeeId > 0n ? ctx.employeeId.toString() : null,
          })
          return jsonOk(res, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

