import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/price-lists/$assignmentId'
)({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelPricingService } = await import(
            '@/modules/sales-channels/services/sales-channel-pricing.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.pricing.manage',
            salesChannelId: params.channelId,
          })

          const updated = await salesChannelPricingService.updateAssignment({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: {
              ...body,
              channelId: params.channelId,
              assignmentId: params.assignmentId,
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
          const { salesChannelPricingService } = await import(
            '@/modules/sales-channels/services/sales-channel-pricing.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.pricing.remove',
            salesChannelId: params.channelId,
          })

          const removed = await salesChannelPricingService.removeAssignment({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            channelId: params.channelId,
            assignmentId: params.assignmentId,
          })
          return jsonOk(removed)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

