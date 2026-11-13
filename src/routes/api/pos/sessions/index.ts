import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/sessions/')({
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
            requiredPermission: 'pos.session.view',
            terminalId,
          })
          const sessions = await posSessionService.listOperatingSessions({
            companyId: ctx.companyId,
            terminalId,
            registerSessionId: url.searchParams.get('registerSessionId') ?? undefined,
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
          const body = await parseJsonBody<{ terminalId?: string }>(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSessionService } = await import(
            '@/modules/pos/services/pos-session.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.session.open',
            terminalId: body.terminalId,
            requireActiveTerminal: true,
          })
          const result = await posSessionService.openOperatingSession({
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

