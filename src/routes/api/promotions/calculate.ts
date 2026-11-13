import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/calculate')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { promotionCalculationService } = await import(
            '@/modules/promotions/services/promotion-calculation.service'
          )
          const ctx = await getTenantContext()
          const result = await promotionCalculationService.calculate({
            ...(body as any),
            companyId: String(body.companyId ?? ctx.companyId),
          })
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

