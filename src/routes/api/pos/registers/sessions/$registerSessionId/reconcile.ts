import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/registers/sessions/$registerSessionId/reconcile')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody<{
            adjustmentAmount?: string | null
            decisionNotes?: string | null
          }>(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posRegisterService } = await import(
            '@/modules/pos/services/pos-register.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.register_session.reconcile',
          })
          const session = await posRegisterService.reconcileRegisterSession({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: {
              registerSessionId: params.registerSessionId,
              adjustmentAmount: body.adjustmentAmount,
              decisionNotes: body.decisionNotes,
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

