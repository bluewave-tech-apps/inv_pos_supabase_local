import { createFileRoute } from '@tanstack/react-router'
import { cancelRefundSchema } from '@/modules/refunds/schemas/refund.schema'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/$refundId/cancel')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const rawBody = await parseJsonBody(request)
          const input = cancelRefundSchema.parse(rawBody)
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundService } = await import(
            '@/modules/refunds/services/refund.service'
          )
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.request.cancel',
          })
          const refund = await refundService.cancelRefundRequest(
            ctx.actor,
            params.refundId,
            input.reason,
          )
          return jsonOk({ refund })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})
