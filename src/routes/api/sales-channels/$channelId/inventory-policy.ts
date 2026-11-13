import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/inventory-policy'
)({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelInventoryService } = await import(
            '@/modules/sales-channels/services/sales-channel-inventory.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.inventory.view',
            salesChannelId: params.channelId,
          })

          const policy = await salesChannelInventoryService.getPolicy(
            ctx.companyId,
            params.channelId
          )
          return jsonOk(policy)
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
          const { salesChannelInventoryService } = await import(
            '@/modules/sales-channels/services/sales-channel-inventory.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.inventory.manage',
            salesChannelId: params.channelId,
          })

          const policy = await salesChannelInventoryService.updatePolicy({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: { ...body, channelId: params.channelId },
          })
          return jsonOk(policy)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

