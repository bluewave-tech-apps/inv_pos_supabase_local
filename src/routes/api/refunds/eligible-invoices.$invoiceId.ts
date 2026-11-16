import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/refunds/utils/api-response'

export const Route = createFileRoute('/api/refunds/eligible-invoices/$invoiceId')({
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
            requiredPermission: 'refunds.request.create',
          })
          const invoice = await refundService.getEligibleInvoice(
            ctx.actor,
            params.invoiceId,
          )
          return jsonOk({ invoice })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})
