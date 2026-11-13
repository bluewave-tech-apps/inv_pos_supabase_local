import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute('/api/sales-channels/$channelId/integrations')({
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
            requiredPermission: 'sales_channels.settings.view',
            salesChannelId: params.channelId,
          })
          const items = await salesChannelIntegrationService.listIntegrations(
            ctx.companyId,
            params.channelId
          )
          return jsonOk(items)
        } catch (err) {
          return jsonError(err)
        }
      },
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

          const item = await salesChannelIntegrationService.upsertIntegration({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.authUserId,
            data: { ...body, channelId: params.channelId },
          })
          return jsonOk(item, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

