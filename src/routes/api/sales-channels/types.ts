import { createFileRoute } from '@tanstack/react-router'
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute('/api/sales-channels/types')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelService } = await import(
            '@/modules/sales-channels/services/sales-channel.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.view',
          })
          const includeInactive = url.searchParams.get('includeInactive') === 'true'
          const channelTypes = await salesChannelService.listChannelTypes(
            ctx.companyId,
            includeInactive
          )
          return jsonOk({ channelTypes })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelService } = await import(
            '@/modules/sales-channels/services/sales-channel.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.settings.update',
          })
          const channelType = await salesChannelService.createChannelType({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: body,
          })
          return jsonCreated({ channelType })
        } catch (err) {
          return jsonError(err)
        }
      },
      PATCH: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelService } = await import(
            '@/modules/sales-channels/services/sales-channel.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.settings.update',
          })
          const channelType = await salesChannelService.updateChannelType({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: body,
          })
          return jsonOk({ channelType })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

