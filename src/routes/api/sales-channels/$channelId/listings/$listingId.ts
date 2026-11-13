import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/listings/$listingId'
)({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelListingService } = await import(
            '@/modules/sales-channels/services/sales-channel-listing.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.listings.view',
            salesChannelId: params.channelId,
          })

          const listing = await salesChannelListingService.getListing(
            ctx.companyId,
            params.channelId,
            params.listingId
          )
          return jsonOk(listing)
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
          const { salesChannelListingService } = await import(
            '@/modules/sales-channels/services/sales-channel-listing.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission:
              body.listingStatus === 'SUSPENDED'
                ? 'sales_channels.listings.unpublish'
                : 'sales_channels.listings.update',
            salesChannelId: params.channelId,
          })

          if (body.listingStatus === 'SUSPENDED') {
            const suspended = await salesChannelListingService.suspendListing({
              companyId: ctx.companyId,
              actorEmployeeId: ctx.employeeId,
              authUserId: ctx.userId,
              enforceRbac: false,
              data: {
                channelId: params.channelId,
                listingId: params.listingId,
                reason: typeof body.reason === 'string' ? body.reason : undefined,
              },
            })
            return jsonOk(suspended)
          }

          const updated = await salesChannelListingService.updateListing({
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
          return jsonOk(updated)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

