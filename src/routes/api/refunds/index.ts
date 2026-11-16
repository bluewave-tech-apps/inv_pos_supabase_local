import { createFileRoute } from '@tanstack/react-router'
import {
  createRefundRequestSchema,
  listRefundsQuerySchema,
} from '@/modules/refunds/schemas/refund.schema'
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const query = listRefundsQuerySchema.parse(
            Object.fromEntries(url.searchParams.entries()),
          )
          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundService } = await import(
            '@/modules/refunds/services/refund.service'
          )

          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.request.view',
            branchId: query.branchId,
          })
          const result = await refundService.listRefunds(ctx.actor, query)
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const rawBody = await parseJsonBody(request)
          const input = createRefundRequestSchema.parse(rawBody)

          const { requireAuthorizedRefundContext } = await import(
            '@/modules/refunds/utils/refund-request-guard.server'
          )
          const { refundService } = await import(
            '@/modules/refunds/services/refund.service'
          )

          const ctx = await requireAuthorizedRefundContext({
            requiredPermission: 'refunds.request.create',
            branchId: input.branchId,
          })
          const refund = await refundService.createRefundRequest(ctx.actor, input)
          return jsonCreated({ refund })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})
