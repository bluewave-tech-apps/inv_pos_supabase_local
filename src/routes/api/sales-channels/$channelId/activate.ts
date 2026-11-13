import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute('/api/sales-channels/$channelId/activate')({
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
            requiredPermission: 'sales_channels.activate',
            salesChannelId: params.channelId,
          })
          const result = await salesChannelService.activateChannel({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: { ...body, channelId: params.channelId },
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

