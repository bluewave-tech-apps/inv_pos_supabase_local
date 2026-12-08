import { createFileRoute } from '@tanstack/react-router'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { TaxCalculationRequestSchema } from '@/modules/taxes/schemas/tax.schema'
import { TaxCalculationService } from '@/modules/taxes/services/tax-calculation.service'
import { parseTaxJsonBody, taxJsonError, taxJsonOk } from '@/modules/taxes/utils/api-response'

export const Route = createFileRoute('/api/taxes/calculate')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: 'taxes.calculate',
            request,
          })
          const body = await parseTaxJsonBody(request)
          const parsed = TaxCalculationRequestSchema.parse(body)
          const res = await TaxCalculationService.calculateDocument({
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
