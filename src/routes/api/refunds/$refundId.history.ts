import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/$refundId/history')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundService } = await import(
            '@/modules/refunds/services/refund.service'
          )
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.request.view_history',
          })
          const history = await refundService.getRefundHistory(
            ctx.actor,
            params.refundId,
          )
          return jsonOk({ history })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})
