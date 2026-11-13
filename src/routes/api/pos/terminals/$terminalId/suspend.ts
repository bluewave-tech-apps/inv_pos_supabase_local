import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/terminals/$terminalId/suspend')({
  server: {
    handlers: {
      POST: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posTerminalService } = await import(
            '@/modules/pos/services/pos-terminal.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.terminal.suspend',
          })
          const updated = await posTerminalService.transitionTerminalStatus({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: {
              terminalId: params.terminalId,
              targetStatus: 'SUSPENDED',
              reason: typeof body.reason === 'string' ? body.reason : undefined,
            },
          })
          return jsonOk(updated)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

