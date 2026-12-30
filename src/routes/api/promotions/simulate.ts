import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/simulate')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionCalculationService } = await import(
            '@/modules/promotions/services/promotion-calculation.service'
          )
          const ctx = await requireAuthorizedPromotionContext('promotions.simulator.run', request)
          const result = await promotionCalculationService.calculate({
            ...(body as any),
            companyId: ctx.companyId.toString(),
            isSimulation: true,
          })
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

