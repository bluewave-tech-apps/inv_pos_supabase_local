import { createFileRoute } from '@tanstack/react-router'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { parseTaxJsonBody, taxJsonError, taxJsonOk } from '@/modules/taxes/utils/api-response'

export const Route = createFileRoute('/api/taxes/groups')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'tax_groups.view',
            request,
          })
          const groups = await TaxManagementService.listTaxGroups(ctx.companyId)
          return taxJsonOk({ groups })
        } catch (err) {
          return taxJsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'tax_groups.manage',
            request,
          })
          const body = await parseTaxJsonBody(request)
          const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
          const created = await TaxManagementService.createTaxGroup(
            ctx.companyId,
            body as never,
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
