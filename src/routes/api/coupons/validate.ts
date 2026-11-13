import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/coupons/validate')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { couponLifecycleService } = await import('@/modules/promotions/services/coupon-lifecycle.service')
          const ctx = await getTenantContext()
          const res = await couponLifecycleService.validateCoupon({
            companyId: String(body.companyId ?? ctx.companyId),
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

