import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/$refundId/submit')({
  server: {
    handlers: {
      POST: async ({ params }) => {
        try {
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundService } = await import(
            '@/modules/refunds/services/refund.service'
          )
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.request.submit',
          })
          const refund = await refundService.submitRefundRequest(
            ctx.actor,
            params.refundId,
          )
          return jsonOk({ refund })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})
