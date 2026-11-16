import { createFileRoute } from '@tanstack/react-router'
import { RetryRefundPaymentSchema } from '@/modules/refunds/schemas/refund.schema'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/$refundId/retry-payment')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const rawBody = await parseJsonBody(request)
          const input = RetryRefundPaymentSchema.parse(rawBody)
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundPaymentService } = await import(
            '@/modules/refunds/services/refund-payment.service'
          )
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.payment.retry',
          })
          const refund = await refundPaymentService.retryFailedPayment(
            ctx.actor,
            params.refundId,
            input,
          )
          return jsonOk({ refund })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})
