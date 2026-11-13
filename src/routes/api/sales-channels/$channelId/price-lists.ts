import { createFileRoute } from '@tanstack/react-router'
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute('/api/sales-channels/$channelId/price-lists')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelPricingService } = await import(
            '@/modules/sales-channels/services/sales-channel-pricing.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.pricing.view',
            salesChannelId: params.channelId,
          })

          const assignments = await salesChannelPricingService.listChannelPriceLists(
            ctx.companyId,
            params.channelId
          )
          return jsonOk({ items: assignments })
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
          const { salesChannelPricingService } = await import(
            '@/modules/sales-channels/services/sales-channel-pricing.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.pricing.assign',
            salesChannelId: params.channelId,
          })

          const assignment = await salesChannelPricingService.assignPriceList({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: { ...body, channelId: params.channelId },
          })
          return jsonCreated(assignment)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

