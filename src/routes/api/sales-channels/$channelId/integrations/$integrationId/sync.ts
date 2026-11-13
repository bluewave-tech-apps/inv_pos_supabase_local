import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/integrations/$integrationId/sync'
)({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelIntegrationService } = await import(
            '@/modules/sales-channels/services/sales-channel-integration.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.settings.update',
            salesChannelId: params.channelId,
          })
          const res = await salesChannelIntegrationService.triggerSync({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.authUserId,
            data: {
              ...body,
              channelId: params.channelId,
              integrationId: params.integrationId,
            },
          })
          return jsonOk(res)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

