import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/sessions/$sessionId/close')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody<{
            actualCash?: string | null
            closingNotes?: string | null
            forceClose?: boolean
            forceCloseReason?: string | null
          }>(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posSessionService } = await import(
            '@/modules/pos/services/pos-session.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: body.forceClose ? 'pos.session.force_close' : 'pos.session.close',
          })
          const session = await posSessionService.closeOperatingSession({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: {
              ...body,
              posSessionId: params.sessionId,
            },
          })
          return jsonOk({ session })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

