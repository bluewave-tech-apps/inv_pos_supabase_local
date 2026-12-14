import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/coupons/$couponId')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        try {
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { couponLifecycleService } = await import('@/modules/promotions/services/coupon-lifecycle.service')
          const ctx = await requireAuthorizedPromotionContext('promotions.coupon.view', request)
          const detail = await couponLifecycleService.getCouponDetail(
            ctx.companyId.toString(),
            params.couponId
          )
          return jsonOk(detail)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

