import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/terminals/$terminalId/status')({
  server: {
    handlers: {
      POST: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const targetStatus = String(body.targetStatus ?? '')
          const permMap: Record<string, string> = {
            ACTIVE: 'pos.terminal.activate',
            SUSPENDED: 'pos.terminal.suspend',
            DECOMMISSIONED: 'pos.terminal.decommission',
          }
          const requiredPermission = permMap[targetStatus] ?? 'pos.terminal.update'
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posTerminalService } = await import(
            '@/modules/pos/services/pos-terminal.service'
          )
          const ctx = await requireAuthorizedPosContext({ requiredPermission })
          const updated = await posTerminalService.transitionTerminalStatus({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: {
              terminalId: params.terminalId,
              targetStatus,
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

