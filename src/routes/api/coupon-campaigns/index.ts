import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/coupon-campaigns/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { couponCampaignService } = await import('@/modules/promotions/services/coupon-campaign.service')
          const ctx = await requireAuthorizedPromotionContext('promotions.coupon_campaign.view', request)
          const items = await couponCampaignService.listCampaigns(ctx.companyId.toString())
          return jsonOk({ items })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { couponCampaignService } = await import('@/modules/promotions/services/coupon-campaign.service')
          const ctx = await requireAuthorizedPromotionContext('promotions.coupon_campaign.create', request)
          const created = await couponCampaignService.createCampaign({
            ...(body as any),
            companyId: ctx.companyId.toString(),
            actorEmployeeId: ctx.employeeId > 0n ? ctx.employeeId.toString() : null,
          })
          return jsonOk(created, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

