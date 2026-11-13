import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/registers/cash-movements')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody<{ movementType?: string }>(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posRegisterService } = await import(
            '@/modules/pos/services/pos-register.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission:
              body.movementType === 'ADJUSTMENT'
                ? 'pos.session.cash_adjustment'
                : 'pos.session.cash_movement',
          })
          const result = await posRegisterService.recordRegisterCashMovement({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: body,
          })
          return jsonOk(result, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

