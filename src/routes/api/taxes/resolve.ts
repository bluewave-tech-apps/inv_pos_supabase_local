import { createFileRoute } from '@tanstack/react-router'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { TaxResolutionContextSchema } from '@/modules/taxes/schemas/tax.schema'
import { TaxResolutionService } from '@/modules/taxes/services/tax-resolution.service'
import { parseTaxJsonBody, taxJsonError, taxJsonOk } from '@/modules/taxes/utils/api-response'

export const Route = createFileRoute('/api/taxes/resolve')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'taxes.calculate',
            request,
          })
          const body = await parseTaxJsonBody(request)
          const parsed = TaxResolutionContextSchema.parse(body)
          const res = await TaxResolutionService.resolveForLine({
            ...parsed,
            companyId: ctx.companyId.toString(),
          })
          return taxJsonOk(res)
        } catch (err) {
          return taxJsonError(err)
        }
      },
    },
  },
})
