import { createFileRoute } from '@tanstack/react-router'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { parseTaxJsonBody, taxJsonError, taxJsonOk } from '@/modules/taxes/utils/api-response'

export const Route = createFileRoute('/api/taxes/$taxId')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'taxes.view',
            request,
          })
          const tax = await TaxManagementService.getTax(ctx.companyId, params.taxId)
          return taxJsonOk(tax)
        } catch (err) {
          return taxJsonError(err)
        }
      },
      PATCH: async ({ request, params }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'taxes.update',
            request,
          })
          const body = await parseTaxJsonBody(request)
          const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
          const updated = await TaxManagementService.updateTax(
            ctx.companyId,
            params.taxId,
            body as never,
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
