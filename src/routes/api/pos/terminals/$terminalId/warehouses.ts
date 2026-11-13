import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/terminals/$terminalId/warehouses')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posTerminalService } = await import(
            '@/modules/pos/services/pos-terminal.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.terminal.warehouses.view',
          })
          const detail = await posTerminalService.getTerminalDetail(
            params.terminalId,
            ctx.companyId
          )
          return jsonOk({ warehouses: detail.warehouses ?? [] })
        } catch (err) {
          return jsonError(err)
        }
      },
      PUT: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posTerminalService } = await import(
            '@/modules/pos/services/pos-terminal.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.terminal.warehouses.manage',
          })
          const warehouses = await posTerminalService.setTerminalWarehouses({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: {
              terminalId: params.terminalId,
              warehouses: body.warehouses ?? [],
            },
          })
          return jsonOk({ warehouses })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})
