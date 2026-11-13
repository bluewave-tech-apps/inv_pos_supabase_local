import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/terminals/$terminalId/activity')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        try {
          const url = new URL(request.url)
          const limit = Number(url.searchParams.get('limit') ?? '50')
          const offset = Number(url.searchParams.get('offset') ?? '0')
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posTerminalService } = await import(
            '@/modules/pos/services/pos-terminal.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.terminal.view',
          })
          const res = await posTerminalService.getTerminalActivityHistory(
            ctx.companyId,
            params.terminalId,
            limit,
            offset
          )
          return jsonOk(res)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

