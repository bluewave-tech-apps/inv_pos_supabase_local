import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/sales/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const terminalId = url.searchParams.get('terminalId') ?? undefined
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSalesService } = await import('@/modules/pos/services/pos-sales.service')

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.sale.history.view',
            terminalId,
            requireAssignedToTerminal: false,
          })

          const sales = await posSalesService.listSalesHistory(ctx.companyId.toString(), {
            terminalId,
            posSessionId: url.searchParams.get('posSessionId') ?? undefined,
            status: url.searchParams.get('status') ?? undefined,
            search: url.searchParams.get('search') ?? undefined,
            limit: url.searchParams.get('limit') ? Number(url.searchParams.get('limit')) : undefined,
          })
          return jsonOk({ sales })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

