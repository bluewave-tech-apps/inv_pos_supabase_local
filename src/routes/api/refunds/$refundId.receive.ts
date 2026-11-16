import { createFileRoute } from '@tanstack/react-router'
import { ReceiveRefundItemsSchema } from '@/modules/refunds/schemas/refund.schema'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/$refundId/receive')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const rawBody = await parseJsonBody(request)
          const input = ReceiveRefundItemsSchema.parse(rawBody)
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundInspectionService } = await import(
            '@/modules/refunds/services/refund-inspection.service'
          )
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.inventory.receive',
            warehouseId: input.warehouseId,
          })
          const refund = await refundInspectionService.receiveItems(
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
