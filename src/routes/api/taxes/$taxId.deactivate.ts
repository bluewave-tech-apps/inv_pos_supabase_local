import { createFileRoute } from '@tanstack/react-router'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { parseTaxJsonBody, taxJsonError, taxJsonOk } from '@/modules/taxes/utils/api-response'

export const Route = createFileRoute('/api/taxes/$taxId/deactivate')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'taxes.deactivate',
            request,
          })
          const body = await parseTaxJsonBody(request)
          const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
          const updated = await TaxManagementService.deactivateTax(
            ctx.companyId,
            params.taxId,
            typeof body.reason === 'string' ? body.reason : null,
            actorEmployeeId,
          )
          return taxJsonOk(updated)
        } catch (err) {
          return taxJsonError(err)
        }
      },
    },
  },
})
