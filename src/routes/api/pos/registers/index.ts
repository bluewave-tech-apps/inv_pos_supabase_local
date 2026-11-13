import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/registers/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posRegisterService } = await import(
            '@/modules/pos/services/pos-register.service'
          )
          const branchId = url.searchParams.get('branchId') ?? undefined
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.register.view',
            branchId,
          })
          const registers = await posRegisterService.listCashRegisters({
            companyId: ctx.companyId,
            storeId: url.searchParams.get('storeId') ?? undefined,
            branchId,
            search: url.searchParams.get('search') ?? undefined,
          })
          return jsonOk({ registers })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posRegisterService } = await import(
            '@/modules/pos/services/pos-register.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.register.create',
          })
          const register = await posRegisterService.createCashRegister({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: body,
          })
          return jsonOk({ register }, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

