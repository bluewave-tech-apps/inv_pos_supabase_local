import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/coupons/redeem')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { couponLifecycleService } = await import('@/modules/promotions/services/coupon-lifecycle.service')
          const ctx = await getTenantContext()
          const res = await couponLifecycleService.redeemCoupon({
            ...(body as any),
            companyId: String(body.companyId ?? ctx.companyId),
            cashierEmployeeId: body.cashierEmployeeId ?? ctx.employeeId?.toString() ?? null,
          })
          return jsonOk(res, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

