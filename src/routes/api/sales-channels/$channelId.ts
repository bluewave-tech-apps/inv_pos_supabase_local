import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute('/api/sales-channels/$channelId')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelService } = await import(
            '@/modules/sales-channels/services/sales-channel.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.view',
            salesChannelId: params.channelId,
          })
          const channel = await salesChannelService.getChannelDetail(
            ctx.companyId,
            params.channelId
          )
          return jsonOk({ channel })
        } catch (err) {
          return jsonError(err)
        }
      },
      PATCH: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelService } = await import(
            '@/modules/sales-channels/services/sales-channel.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.update',
            salesChannelId: params.channelId,
          })
          const channel = await salesChannelService.updateChannel({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: { ...body, channelId: params.channelId },
          })
          return jsonOk({ channel })
        } catch (err) {
          return jsonError(err)
        }
      },
      DELETE: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelService } = await import(
            '@/modules/sales-channels/services/sales-channel.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.delete',
            salesChannelId: params.channelId,
          })
          const result = await salesChannelService.deleteChannel({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            channelId: params.channelId,
            reason: typeof body.reason === 'string' ? body.reason : undefined,
          })
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

