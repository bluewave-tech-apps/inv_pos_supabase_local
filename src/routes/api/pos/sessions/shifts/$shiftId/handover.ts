import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/sessions/shifts/$shiftId/handover')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSessionService } = await import(
            '@/modules/pos/services/pos-session.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.shift.handover',
          })
          const result = await posSessionService.handoverEmployeeShift({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: {
              ...body,
              shiftId: params.shiftId,
            },
          })
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

