import { createFileRoute } from '@tanstack/react-router'
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'
import type { SalesChannelListingStatus } from '@/modules/sales-channels/types/sales-channels.types'

export const Route = createFileRoute('/api/sales-channels/$channelId/listings')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          const url = new URL(request.url)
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

          const result = await salesChannelListingService.listListings(ctx.companyId, {
            channelId: params.channelId,
            search: url.searchParams.get('search') ?? undefined,
            categoryId: url.searchParams.get('categoryId') ?? undefined,
            brandId: url.searchParams.get('brandId') ?? undefined,
            listingStatus: (url.searchParams.get('listingStatus') ??
              undefined) as SalesChannelListingStatus | undefined,
            page: url.searchParams.get('page')
              ? Number(url.searchParams.get('page'))
              : 1,
            pageSize: url.searchParams.get('pageSize')
              ? Number(url.searchParams.get('pageSize'))
              : 25,
          })
          return jsonOk(result)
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
          const { salesChannelListingService } = await import(
            '@/modules/sales-channels/services/sales-channel-listing.service'
          )

          const perm =
            body.listingStatus === 'PUBLISHED'
              ? 'sales_channels.listings.publish'
              : 'sales_channels.listings.create'

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: perm,
            salesChannelId: params.channelId,
          })

          const listing = await salesChannelListingService.createListing({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: { ...body, channelId: params.channelId },
          })
          return jsonCreated(listing)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

