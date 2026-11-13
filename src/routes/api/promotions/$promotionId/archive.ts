import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId/archive')({
  server: {
    handlers: {
      POST: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { promotionManagementService } = await import('@/modules/promotions/services/promotion-management.service')
          const ctx = await getTenantContext()
          const result = await promotionManagementService.archivePromotion(
            String(body.companyId ?? ctx.companyId),
            params.promotionId,
            body.actorEmployeeId ?? ctx.employeeId?.toString() ?? null
          )
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

