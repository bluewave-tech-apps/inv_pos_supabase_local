import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/pin/unlock')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posEmployeeService } = await import(
            '@/modules/pos/services/pos-employee.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.pin.unlock',
          })
          const summary = await posEmployeeService.unlockEmployeePin({
            companyId: ctx.companyId,
            employeeId: String(body.employeeId ?? ''),
            actorEmployeeId: ctx.employeeId,
          })
          return jsonOk(summary)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

