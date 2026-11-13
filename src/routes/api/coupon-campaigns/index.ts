import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/coupon-campaigns/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { couponCampaignService } = await import('@/modules/promotions/services/coupon-campaign.service')
          const ctx = await getTenantContext()
          const items = await couponCampaignService.listCampaigns(
            url.searchParams.get('companyId') ?? ctx.companyId.toString()
          )
          return jsonOk({ items })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { couponCampaignService } = await import('@/modules/promotions/services/coupon-campaign.service')
          const ctx = await getTenantContext()
          const created = await couponCampaignService.createCampaign({
            ...(body as any),
            companyId: String(body.companyId ?? ctx.companyId),
            actorEmployeeId: body.actorEmployeeId ?? ctx.employeeId?.toString() ?? null,
          })
          return jsonOk(created, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

