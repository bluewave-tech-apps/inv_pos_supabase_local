import { createFileRoute } from '@tanstack/react-router'
import { ExecuteExchangeSchema } from '@/modules/refunds/schemas/refund.schema'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/$refundId/exchange')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const rawBody = await parseJsonBody(request)
          const input = ExecuteExchangeSchema.parse(rawBody)
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundService } = await import('@/modules/refunds/services/refund.service')
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.payment.process',
          })
          const result = await refundService.executeExchangeRefund(
            ctx.actor,
            params.refundId,
            input,
          )
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})
