import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/coupons/validate')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { couponLifecycleService } = await import('@/modules/promotions/services/coupon-lifecycle.service')
          const ctx = await requireAuthorizedPromotionContext(
            ['promotions.coupon.validate', 'pos.sale.create'],
            request
          )
          const res = await couponLifecycleService.validateCoupon({
            companyId: ctx.companyId.toString(),
            code: String(body.code ?? ''),
            customerId: body.customerId ?? null,
            channel: body.channel ?? null,
            rateLimitKey: body.rateLimitKey ?? null,
          })
          return jsonOk(res)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

