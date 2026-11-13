import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/terminals/$terminalId')({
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
            requiredPermission: 'pos.terminal.view',
          })
          const detail = await posTerminalService.getTerminalDetail(
            params.terminalId,
            ctx.companyId
          )
          return jsonOk(detail)
        } catch (err) {
          return jsonError(err)
        }
      },
      PATCH: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posTerminalService } = await import(
            '@/modules/pos/services/pos-terminal.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.terminal.update',
          })
          const updated = await posTerminalService.updateTerminal({
            companyId: ctx.companyId,
            terminalId: params.terminalId,
            actorEmployeeId: ctx.employeeId,
            data: body,
          })
          return jsonOk(updated)
        } catch (err) {
          return jsonError(err)
        }
      },
      DELETE: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posTerminalService } = await import(
            '@/modules/pos/services/pos-terminal.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.terminal.delete',
          })
          const res = await posTerminalService.softDeleteDraftTerminal({
            companyId: ctx.companyId,
            terminalId: params.terminalId,
            actorEmployeeId: ctx.employeeId,
            reason: typeof body.reason === 'string' ? body.reason : undefined,
          })
          return jsonOk(res)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

