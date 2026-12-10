import { createFileRoute } from '@tanstack/react-router'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { parseTaxJsonBody, taxJsonError, taxJsonOk } from '@/modules/taxes/utils/api-response'

export const Route = createFileRoute('/api/taxes/$taxId/rates')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'tax_rates.view',
            request,
          })
          const rates = await TaxManagementService.listTaxRates(ctx.companyId, params.taxId)
          return taxJsonOk({ rates })
        } catch (err) {
          return taxJsonError(err)
        }
      },
      POST: async ({ request, params }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'tax_rates.create',
            request,
          })
          const body = await parseTaxJsonBody(request)
          const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
          const created = await TaxManagementService.createTaxRate(
            ctx.companyId,
            { ...(body as Record<string, unknown>), taxId: params.taxId } as never,
            actorEmployeeId,
          )
          return taxJsonOk(created, 201)
        } catch (err) {
          return taxJsonError(err)
        }
      },
    },
  },
})
