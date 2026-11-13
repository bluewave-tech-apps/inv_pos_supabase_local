import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { promotionManagementService } = await import(
            '@/modules/promotions/services/promotion-management.service'
          )
          const ctx = await getTenantContext()
          const detail = await promotionManagementService.getPromotionDetail(
            ctx.companyId.toString(),
            params.promotionId
          )
          return jsonOk(detail)
        } catch (err) {
          return jsonError(err)
        }
      },
      PATCH: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { promotionManagementService } = await import(
            '@/modules/promotions/services/promotion-management.service'
          )
          const ctx = await getTenantContext()
          const updated = await promotionManagementService.updatePromotionDraft({
            ...(body as any),
            companyId: String(body.companyId ?? ctx.companyId),
            promotionId: params.promotionId,
            actorEmployeeId: body.actorEmployeeId ?? ctx.employeeId?.toString() ?? null,
          })
          return jsonOk(updated)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

