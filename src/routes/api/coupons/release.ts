import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/coupons/release')({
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
            ['promotions.coupon.release', 'pos.sale.create'],
            request
          )
          const res = await couponLifecycleService.releaseCouponReservation(
            ctx.companyId.toString(),
            String(body.reservationToken ?? ''),
            ctx.employeeId > 0n ? ctx.employeeId.toString() : null
          )
          return jsonOk(res)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

