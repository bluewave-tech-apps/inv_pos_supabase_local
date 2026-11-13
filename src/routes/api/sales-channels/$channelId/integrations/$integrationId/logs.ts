import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/integrations/$integrationId/logs'
)({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelIntegrationService } = await import(
            '@/modules/sales-channels/services/sales-channel-integration.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.audit.view',
            salesChannelId: params.channelId,
          })
          const logs = await salesChannelIntegrationService.listLogs({
            companyId: ctx.companyId,
            channelId: params.channelId,
            integrationId: params.integrationId,
          })
          return jsonOk(logs)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

