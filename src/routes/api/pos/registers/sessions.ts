import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/registers/sessions')({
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
            requiredPermission: 'pos.register_session.view',
            branchId,
          })
          const sessions = await posRegisterService.listRegisterSessions({
            companyId: ctx.companyId,
            storeId: url.searchParams.get('storeId') ?? undefined,
            branchId,
            cashRegisterId: url.searchParams.get('cashRegisterId') ?? undefined,
            status: url.searchParams.get('status') ?? undefined,
            limit: url.searchParams.get('limit') ? Number(url.searchParams.get('limit')) : undefined,
          })
          return jsonOk({ sessions })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody<{ posTerminalId?: string | null }>(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posRegisterService } = await import(
            '@/modules/pos/services/pos-register.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.register_session.open',
            terminalId: body.posTerminalId ?? undefined,
          })
          const session = await posRegisterService.openRegisterSession({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: body,
          })
          return jsonOk({ session }, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

