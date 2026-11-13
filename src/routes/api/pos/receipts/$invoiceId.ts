import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/receipts/$invoiceId')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSalesService } = await import('@/modules/pos/services/pos-sales.service')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.sale.history.view',
            requireAssignedToTerminal: false,
          })
          const receipt = await posSalesService.getInvoiceReceipt(
            ctx.companyId.toString(),
            params.invoiceId
          )
          return jsonOk({ receipt })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

