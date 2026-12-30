import { createFileRoute } from '@tanstack/react-router'
import { ListCouponsInputSchema } from '@/modules/promotions/schemas/coupon.schema'
import { jsonError, jsonOk } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/coupons/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { couponLifecycleService } = await import(
            '@/modules/promotions/services/coupon-lifecycle.service'
          )
          const ctx = await requireAuthorizedPromotionContext('promotions.coupon.view', request)
          const sp = url.searchParams
          const input = ListCouponsInputSchema.parse({
            companyId: ctx.companyId.toString(),
            search: sp.get('search') || undefined,
            status: sp.get('status') || undefined,
            campaignId: sp.get('campaignId') || undefined,
            validity: sp.get('validity') || undefined,
            usage: sp.get('usage') || undefined,
            page: sp.get('page') || undefined,
            pageSize: sp.get('pageSize') || undefined,
          })
          const result = await couponLifecycleService.listCouponsPaginated(input)
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

