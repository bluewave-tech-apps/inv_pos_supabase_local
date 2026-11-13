import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/listings/$listingId/unpublish'
)({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelListingService } = await import(
            '@/modules/sales-channels/services/sales-channel-listing.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.listings.unpublish',
            salesChannelId: params.channelId,
          })

          const listing = await salesChannelListingService.unpublishListing({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: {
              ...body,
              channelId: params.channelId,
              listingId: params.listingId,
            },
          })
          return jsonOk(listing)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

