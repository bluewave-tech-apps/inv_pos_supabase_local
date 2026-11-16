import { createFileRoute } from '@tanstack/react-router'
import { ReverseCompletedRefundSchema } from '@/modules/refunds/schemas/refund.schema'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/$refundId/reverse')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const rawBody = await parseJsonBody(request)
          const input = ReverseCompletedRefundSchema.parse(rawBody)
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundService } = await import('@/modules/refunds/services/refund.service')
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.exception.reverse_completed',
          })
          const refund = await refundService.performCompletedRefundReversal(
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
