import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/integrations/$integrationId/test'
)({
  server: {
    handlers: {
      POST: async ({ params }) => {
        try {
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
          const res = await salesChannelIntegrationService.testConnection({
            companyId: ctx.companyId,
            integrationId: params.integrationId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.authUserId,
          })
          return jsonOk(res)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

