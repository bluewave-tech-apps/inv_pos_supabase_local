import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/registers/sessions/$registerSessionId/close')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody<{
            actualCash?: string
            closingNotes?: string | null
            varianceApprovalId?: string | null
            forceClose?: boolean
            forceCloseReason?: string
            denominations?: Record<string, number>
          }>(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posRegisterService } = await import(
            '@/modules/pos/services/pos-register.service'
          )

          if (body.forceClose) {
            const ctx = await requireAuthorizedPosContext({
              requiredPermission: 'pos.register_session.force_close',
            })
            const session = await posRegisterService.forceCloseRegisterSession({
              companyId: ctx.companyId,
              actorEmployeeId: ctx.employeeId,
              registerSessionId: params.registerSessionId,
              actualCash: body.actualCash,
              reason: body.forceCloseReason || body.closingNotes || 'Forced register close',
            })
            return jsonOk({ session })
          }

          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.register_session.close',
          })
          const session = await posRegisterService.closeRegisterSession({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: {
              registerSessionId: params.registerSessionId,
              actualCash: body.actualCash,
              closingNotes: body.closingNotes,
              varianceApprovalId: body.varianceApprovalId,
            },
            denominations: body.denominations,
          })
          return jsonOk({ session })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

