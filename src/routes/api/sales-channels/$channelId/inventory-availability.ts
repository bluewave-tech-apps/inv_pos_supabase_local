import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/inventory-availability'
)({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          const url = new URL(request.url)
          const idsParam = url.searchParams.get('productVariantIds') ?? ''
          const productVariantIds = idsParam
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)

          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelInventoryService } = await import(
            '@/modules/sales-channels/services/sales-channel-inventory.service'
          )

          const warehouseId = url.searchParams.get('warehouseId') ?? undefined
          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.inventory.view',
            salesChannelId: params.channelId,
            warehouseId: warehouseId ?? null,
          })

          const items = await salesChannelInventoryService.computeAvailability(
            ctx.companyId,
            {
              channelId: params.channelId,
              productVariantIds,
              warehouseId,
              uomId: url.searchParams.get('uomId') ?? undefined,
            }
          )
          return jsonOk({ items })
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
          const { salesChannelInventoryService } = await import(
            '@/modules/sales-channels/services/sales-channel-inventory.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.inventory.view',
            salesChannelId: params.channelId,
            warehouseId:
              typeof body.warehouseId === 'string' ? body.warehouseId : null,
          })

          const items = await salesChannelInventoryService.computeAvailability(
            ctx.companyId,
            { ...body, channelId: params.channelId }
          )
          return jsonOk({ items })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

