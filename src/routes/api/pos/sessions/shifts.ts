import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/sessions/shifts')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSessionService } = await import(
            '@/modules/pos/services/pos-session.service'
          )
          const terminalId = url.searchParams.get('terminalId') ?? undefined
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.shift.view',
            terminalId,
          })
          const shifts = await posSessionService.listEmployeeShifts({
            companyId: ctx.companyId,
            terminalId,
            registerSessionId: url.searchParams.get('registerSessionId') ?? undefined,
            employeeId: url.searchParams.get('employeeId') ?? undefined,
            status: url.searchParams.get('status') ?? undefined,
          })
          return jsonOk({ shifts })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody<{ terminalId?: string; employeeId?: string }>(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSessionService } = await import(
            '@/modules/pos/services/pos-session.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.shift.start',
            terminalId: body.terminalId,
            requireActiveTerminal: true,
          })
          const shift = await posSessionService.startEmployeeShift({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            employeeId: body.employeeId,
            data: body,
          })
          return jsonOk({ shift }, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

