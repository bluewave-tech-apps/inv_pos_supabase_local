import { createFileRoute } from '@tanstack/react-router'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { TaxManagementService } from '@/modules/taxes/services/tax-management.service'
import { parseTaxJsonBody, taxJsonError, taxJsonOk } from '@/modules/taxes/utils/api-response'

export const Route = createFileRoute('/api/taxes/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'taxes.view',
            request,
          })
          const url = new URL(request.url)
          const isActiveParam = url.searchParams.get('isActive')
          const rows = await TaxManagementService.listTaxes(ctx.companyId, {
            isActive:
              isActiveParam === null ? undefined : isActiveParam === 'true',
            search: url.searchParams.get('search') ?? undefined,
            date: url.searchParams.get('date') ?? undefined,
          })
          return taxJsonOk({ taxes: rows })
        } catch (err) {
          return taxJsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'taxes.create',
            request,
          })
          const body = await parseTaxJsonBody(request)
          const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId : null
          const created = await TaxManagementService.createTax(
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
