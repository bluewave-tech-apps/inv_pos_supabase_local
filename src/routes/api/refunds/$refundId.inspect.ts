import { createFileRoute } from '@tanstack/react-router'
import { InspectRefundItemsSchema } from '@/modules/refunds/schemas/refund.schema'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/$refundId/inspect')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const rawBody = await parseJsonBody(request)
          const input = InspectRefundItemsSchema.parse(rawBody)
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundInspectionService } = await import(
            '@/modules/refunds/services/refund-inspection.service'
          )
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.inventory.inspect',
            warehouseId: input.warehouseId,
          })
          const refund = await refundInspectionService.inspectItems(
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
