import { createFileRoute } from '@tanstack/react-router'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { parseTaxJsonBody, taxJsonError, taxJsonOk } from '@/modules/taxes/utils/api-response'

export const Route = createFileRoute('/api/taxes/groups/$groupId')({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'tax_groups.manage',
            request,
          })
          const body = await parseTaxJsonBody(request)
          const updated = await TaxManagementService.updateTaxGroup(
            ctx.companyId,
            params.groupId,
            body as never,
            ctx.employeeId,
          )
          return taxJsonOk(updated)
        } catch (err) {
          return taxJsonError(err)
        }
      },
    },
  },
})
