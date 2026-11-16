import { createFileRoute } from '@tanstack/react-router'
import { refundApprovalDecisionSchema } from '@/modules/refunds/schemas/refund.schema'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/$refundId/approve')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const rawBody = await parseJsonBody(request)
          const input = refundApprovalDecisionSchema.parse(rawBody)
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundApprovalService } = await import(
            '@/modules/refunds/services/refund-approval.service'
          )
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.approval.approve',
          })
          const refund = await refundApprovalService.approveRefund(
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
