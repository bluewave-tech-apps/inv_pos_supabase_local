import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/coupons/reserve')({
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
            ['promotions.coupon.reserve', 'pos.sale.create'],
            request
          )
          const res = await couponLifecycleService.reserveCoupon({
            companyId: ctx.companyId.toString(),
            code: String(body.code ?? ''),
            customerId: body.customerId ?? null,
            salesOrderId: body.salesOrderId ?? null,
            salesInvoiceId: body.salesInvoiceId ?? null,
            channel: body.channel ?? 'POS',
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

