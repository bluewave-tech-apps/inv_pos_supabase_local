import { createFileRoute } from '@tanstack/react-router'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { parseTaxJsonBody, taxJsonError, taxJsonOk } from '@/modules/taxes/utils/api-response'

export const Route = createFileRoute('/api/taxes/settings')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'tax_settings.view',
            request,
          })
          const settings = await TaxManagementService.getTaxSettings(ctx.companyId)
          return taxJsonOk(settings)
        } catch (err) {
          return taxJsonError(err)
        }
      },
      PUT: async ({ request }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'tax_settings.update',
            request,
          })
          const body = await parseTaxJsonBody(request)
          const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
          const updated = await TaxManagementService.updateTaxSettings(
            ctx.companyId,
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
