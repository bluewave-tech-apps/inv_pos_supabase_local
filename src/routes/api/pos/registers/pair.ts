import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/registers/pair')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody<{ posTerminalId?: string }>(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posRegisterService } = await import(
            '@/modules/pos/services/pos-register.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.register.pair',
            terminalId: body.posTerminalId,
          })
          const pairing = await posRegisterService.pairTerminalRegister({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: body,
          })
          return jsonOk({ pairing }, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

