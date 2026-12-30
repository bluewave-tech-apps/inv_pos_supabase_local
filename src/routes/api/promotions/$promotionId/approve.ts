import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId/approve')({
  server: {
    handlers: {
      POST: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionApprovalService } = await import('@/modules/promotions/services/promotion-approval.service')
          const ctx = await requireAuthorizedPromotionContext('promotions.promotion.approve', request)
          const actorEmployeeId = ctx.employeeId > 0n ? ctx.employeeId.toString() : null
          let allowSelfApproval = false
          if (actorEmployeeId) {
            const { authorizeOperation } = await import(
              '@/modules/rbac/services/operation-authorizer.server'
            )
            const canBypass = await authorizeOperation({
              requiredPermission: 'promotions.promotion.bypass_sod',
              employeeId: actorEmployeeId,
              authUserId: ctx.authUserId,
              throwOnDenied: false,
            })
            allowSelfApproval = canBypass.allowed
          }
          const result = await promotionApprovalService.approveVersion(
            {
              companyId: ctx.companyId.toString(),
              promotionId: params.promotionId,
              versionId: String(body.versionId ?? ''),
              actorEmployeeId,
            },
            { allowSelfApproval }
          )
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

