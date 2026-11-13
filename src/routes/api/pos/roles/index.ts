import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/pos/utils/api-response'

export const Route = createFileRoute('/api/pos/roles/')({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { requireAuthorizedPosContext } = await import(
            '@/modules/pos/utils/pos-request-guard.server'
          )
          const { posEmployeeService } = await import(
            '@/modules/pos/services/pos-employee.service'
          )
          const ctx = await requireAuthorizedPosContext({
            requiredPermission: 'pos.admin.roles.view',
          })
          const matrix = await posEmployeeService.getPosRolesAndMatrix(ctx.companyId)
          return jsonOk(matrix)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

