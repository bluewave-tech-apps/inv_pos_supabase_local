import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { requireAuthenticatedContext } from '@/modules/auth/services/request-guard.server'
import { PosPricingService } from '@/modules/pos/services/pos-pricing.service'
import { TaxCalculationLineInputSchema } from '@/modules/taxes/schemas/tax.schema'
import { parseTaxJsonBody, taxJsonError, taxJsonOk } from '@/modules/taxes/utils/api-response'

const PosCalculateTaxesBodySchema = z.object({
  posTerminalId: z.string().nullable().optional(),
  salesChannelId: z.string().nullable().optional(),
  branchId: z.string().nullable().optional(),
  customerId: z.string().nullable().optional(),
  currencyCode: z.string().min(3).max(10).optional(),
  transactionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  orderLevelDiscountAmount: z.string().optional(),
  lines: z.array(TaxCalculationLineInputSchema).max(500),
})

export const Route = createFileRoute('/api/pos/calculate-taxes')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const ctx = await requireAuthenticatedContext({
            requiredPermission: ['taxes.calculate', 'pos.sale.create'],
            request,
          })
          const body = await parseTaxJsonBody(request)
          const parsed = PosCalculateTaxesBodySchema.parse(body)
          const res = await PosPricingService.calculateCartTaxes({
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
