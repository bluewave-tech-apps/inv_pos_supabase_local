import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute('/api/sales-channels/$channelId/settings')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelSettingsService } = await import(
            '@/modules/sales-channels/services/sales-channel-settings.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.settings.view',
            salesChannelId: params.channelId,
          })
          const result = await salesChannelSettingsService.getSettings(
            ctx.companyId,
            params.channelId
          )
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
      PUT: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelSettingsService } = await import(
            '@/modules/sales-channels/services/sales-channel-settings.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.settings.update',
            salesChannelId: params.channelId,
          })

          if (body.kind === 'order' || body.orderSettings) {
            const payload =
              typeof body.orderSettings === 'object' && body.orderSettings !== null
                ? (body.orderSettings as Record<string, unknown>)
                : body
            const orderSettings =
              await salesChannelSettingsService.upsertOrderSettings({
                companyId: ctx.companyId,
                actorEmployeeId: ctx.employeeId,
                authUserId: ctx.userId,
                enforceRbac: false,
                data: { ...payload, channelId: params.channelId },
              })
            return jsonOk({ orderSettings })
          }

          const payload =
            typeof body.settings === 'object' && body.settings !== null
              ? (body.settings as Record<string, unknown>)
              : body
          const settings = await salesChannelSettingsService.upsertSettings({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: { ...payload, channelId: params.channelId },
          })
          return jsonOk({ settings })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

