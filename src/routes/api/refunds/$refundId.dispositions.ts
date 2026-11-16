import { createFileRoute } from '@tanstack/react-router'
import { RecordDispositionsSchema } from '@/modules/refunds/schemas/refund.schema'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/$refundId/dispositions')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const rawBody = await parseJsonBody(request)
          const input = RecordDispositionsSchema.parse(rawBody)
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundInventoryService } = await import(
            '@/modules/refunds/services/refund-inventory.service'
          )
          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.inventory.dispose',
            warehouseId: input.dispositions[0]?.warehouseId,
          })
          const refund = await refundInventoryService.recordDispositions(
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
