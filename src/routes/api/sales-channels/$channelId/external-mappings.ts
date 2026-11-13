import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/external-mappings'
)({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          const url = new URL(request.url)
          const entityType = url.searchParams.get('entityType') as any
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelExternalMappingService } = await import(
            '@/modules/sales-channels/services/sales-channel-external-mapping.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.listings.view',
            salesChannelId: params.channelId,
          })
          const items = await salesChannelExternalMappingService.listMappings({
            companyId: ctx.companyId,
            channelId: params.channelId,
            entityType: entityType || undefined,
          })
          return jsonOk(items)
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
          const { salesChannelExternalMappingService } = await import(
            '@/modules/sales-channels/services/sales-channel-external-mapping.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.listings.manage',
            salesChannelId: params.channelId,
          })
          const item = await salesChannelExternalMappingService.upsertMapping({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.authUserId,
            data: { ...body, channelId: params.channelId },
          })
          return jsonOk(item, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

