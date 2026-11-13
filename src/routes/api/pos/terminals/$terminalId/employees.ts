import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/terminals/$terminalId/employees')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        try {
          const url = new URL(request.url)
          const includeInactive = url.searchParams.get('includeInactive') === 'true'
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posEmployeeService } = await import(
            '@/modules/pos/services/pos-employee.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.employee.view',
          })
          const rows = await posEmployeeService.listTerminalEmployees(
            ctx.companyId,
            params.terminalId,
            includeInactive
          )
          return jsonOk({ employees: rows })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posEmployeeService } = await import(
            '@/modules/pos/services/pos-employee.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.employee.assign',
          })
          const created = await posEmployeeService.assignEmployee({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            data: { ...body, terminalId: params.terminalId },
          })
          return jsonOk(created, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
      DELETE: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posEmployeeService } = await import(
            '@/modules/pos/services/pos-employee.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.employee.revoke',
          })
          const revoked = await posEmployeeService.revokeAssignment({
            companyId: ctx.companyId,
            assignmentId: String(body.assignmentId ?? ''),
            actorEmployeeId: ctx.employeeId,
            reason: typeof body.reason === 'string' ? body.reason : undefined,
          })
          return jsonOk(revoked)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

