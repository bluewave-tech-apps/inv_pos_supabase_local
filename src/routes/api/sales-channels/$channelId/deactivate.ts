import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/deactivate'
)({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelService } = await import(
            '@/modules/sales-channels/services/sales-channel.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.deactivate',
            salesChannelId: params.channelId,
          })
          const targetStatus =
            body.targetStatus === 'SUSPENDED' ? 'SUSPENDED' : 'INACTIVE'
          const result = await salesChannelService.deactivateChannel({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            targetStatus,
            enforceRbac: false,
            data: {
              channelId: params.channelId,
              reason: typeof body.reason === 'string' ? body.reason : undefined,
            },
          })
          return jsonOk(
            result,
            result.status === 'PENDING_APPROVAL' ? 202 : 200
          )
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

