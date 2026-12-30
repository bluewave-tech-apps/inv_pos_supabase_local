import { createFileRoute } from '@tanstack/react-router'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { TaxResolutionService } from '@/modules/taxes/services/tax-resolution.service'
import { parseTaxJsonBody, taxJsonError, taxJsonOk } from '@/modules/taxes/utils/api-response'

export const Route = createFileRoute('/api/taxes/variants/$variantId')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'tax_assignments.view',
            request,
          })
          const url = new URL(request.url)
          const res = await TaxResolutionService.getVariantTaxAssignments(
            ctx.companyId,
            params.variantId,
            url.searchParams.get('transactionDate') ?? undefined,
          )
          return taxJsonOk(res)
        } catch (err) {
          return taxJsonError(err)
        }
      },
      PUT: async ({ request, params }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'tax_assignments.manage',
            request,
          })
          const body = await parseTaxJsonBody(request)
          const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
          const res = await TaxResolutionService.saveVariantTaxAssignments(
            ctx.companyId,
            params.variantId,
            body as never,
            actorEmployeeId,
          )
          return taxJsonOk(res)
        } catch (err) {
          return taxJsonError(err)
        }
      },
    },
  },
})
