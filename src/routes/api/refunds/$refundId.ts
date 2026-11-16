import { createFileRoute } from '@tanstack/react-router'
import { updateDraftRefundSchema } from '@/modules/refunds/schemas/refund.schema'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/$refundId')({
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
            requiredPermission: 'refunds.request.view_details',
          })
          const refund = await refundService.getRefundById(ctx.actor, params.refundId)
          return jsonOk({ refund })
        } catch (err) {
          return jsonError(err)
        }
      },
      PATCH: async ({ request, params }) => {
        try {
          const rawBody = await parseJsonBody(request)
          const input = updateDraftRefundSchema.parse(rawBody)
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundService } = await import(
            '@/modules/refunds/services/refund.service'
          )
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.request.edit_draft',
          })
          const refund = await refundService.updateDraftRefund(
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
