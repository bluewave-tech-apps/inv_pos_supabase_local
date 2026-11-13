import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId/clone')({
  server: {
    handlers: {
      POST: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { promotionManagementService } = await import('@/modules/promotions/services/promotion-management.service')
          const ctx = await getTenantContext()
          const result = await promotionManagementService.clonePromotion({
            companyId: String(body.companyId ?? ctx.companyId),
            sourcePromotionId: params.promotionId,
            newCode: String(body.newCode ?? ''),
            newName: String(body.newName ?? ''),
            actorEmployeeId: body.actorEmployeeId ?? ctx.employeeId?.toString() ?? null,
          })
          return jsonOk(result, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

