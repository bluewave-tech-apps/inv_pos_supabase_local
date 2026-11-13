import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/approvals/$approvalId/decide'
)({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelApprovalService } = await import(
            '@/modules/sales-channels/services/sales-channel-approval.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.activate',
          })

          const approval = await salesChannelApprovalService.decideApprovalRequest({
            companyId: ctx.companyId,
            approverEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: true,
            data: {
              ...body,
              approvalRequestId: params.approvalId,
            },
          })
          return jsonOk({ approval })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

