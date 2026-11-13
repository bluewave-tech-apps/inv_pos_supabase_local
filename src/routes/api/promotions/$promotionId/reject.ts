import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId/reject')({
  server: {
    handlers: {
      POST: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { promotionApprovalService } = await import('@/modules/promotions/services/promotion-approval.service')
          const ctx = await getTenantContext()
          const result = await promotionApprovalService.rejectVersion({
            companyId: String(body.companyId ?? ctx.companyId),
            promotionId: params.promotionId,
            versionId: String(body.versionId ?? ''),
            reason: String(body.reason ?? ''),
            actorEmployeeId: body.actorEmployeeId ?? ctx.employeeId?.toString() ?? null,
          })
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

