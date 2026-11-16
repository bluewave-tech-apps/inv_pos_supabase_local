import { createFileRoute } from '@tanstack/react-router'
import { refundRejectSchema } from '@/modules/refunds/schemas/refund.schema'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/$refundId/reject')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const rawBody = await parseJsonBody(request)
          const input = refundRejectSchema.parse(rawBody)
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundApprovalService } = await import(
            '@/modules/refunds/services/refund-approval.service'
          )
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.approval.reject',
          })
          const refund = await refundApprovalService.rejectRefund(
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
