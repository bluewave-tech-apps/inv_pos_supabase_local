import { createFileRoute } from '@tanstack/react-router'
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/fulfillment-locations'
)({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelFulfillmentService } = await import(
            '@/modules/sales-channels/services/sales-channel-fulfillment.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.fulfillment.view',
            salesChannelId: params.channelId,
          })

          const locations = await salesChannelFulfillmentService.listLocations(
            ctx.companyId,
            params.channelId
          )
          return jsonOk({ items: locations })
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
          const { salesChannelFulfillmentService } = await import(
            '@/modules/sales-channels/services/sales-channel-fulfillment.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.fulfillment.assign_warehouse',
            salesChannelId: params.channelId,
          })

          const created = await salesChannelFulfillmentService.assignLocation({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: true,
            data: { ...body, channelId: params.channelId },
          })
          return jsonCreated(created)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

