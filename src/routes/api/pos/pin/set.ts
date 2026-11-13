import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/pin/set')({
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
            requiredPermission: 'pos.pin.set_own',
          })
          const targetEmployeeId = String(body.employeeId ?? ctx.employeeId)
          if (targetEmployeeId !== ctx.employeeId.toString()) {
            await requireAuthorizedPosContext({
              requiredPermission: 'pos.pin.reset_others',
            })
          }
          const summary = await posEmployeeService.setEmployeePin({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: { employeeId: targetEmployeeId, pin: body.pin },
          })
          return jsonOk(summary)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

