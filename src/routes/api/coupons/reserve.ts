import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/coupons/reserve')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { couponLifecycleService } = await import('@/modules/promotions/services/coupon-lifecycle.service')
          const ctx = await getTenantContext()
          const res = await couponLifecycleService.reserveCoupon({
            companyId: String(body.companyId ?? ctx.companyId),
            code: String(body.code ?? ''),
            customerId: body.customerId ?? null,
            salesOrderId: body.salesOrderId ?? null,
            salesInvoiceId: body.salesInvoiceId ?? null,
            channel: body.channel ?? 'POS',
            actorEmployeeId: body.actorEmployeeId ?? ctx.employeeId?.toString() ?? null,
          })
          return jsonOk(res, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

