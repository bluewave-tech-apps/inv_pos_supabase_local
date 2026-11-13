import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/fulfillment-locations/$locationId'
)({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelFulfillmentService } = await import(
            '@/modules/sales-channels/services/sales-channel-fulfillment.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.fulfillment.manage',
            salesChannelId: params.channelId,
          })

          const updated = await salesChannelFulfillmentService.updateLocation({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: true,
            data: {
              ...body,
              channelId: params.channelId,
              locationId: params.locationId,
            },
          })
          return jsonOk(updated)
        } catch (err) {
          return jsonError(err)
        }
      },
      DELETE: async ({ params }) => {
        try {
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelFulfillmentService } = await import(
            '@/modules/sales-channels/services/sales-channel-fulfillment.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.fulfillment.manage',
            salesChannelId: params.channelId,
          })

          const removed = await salesChannelFulfillmentService.removeLocation({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: true,
            channelId: params.channelId,
            locationId: params.locationId,
          })
          return jsonOk(removed)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

