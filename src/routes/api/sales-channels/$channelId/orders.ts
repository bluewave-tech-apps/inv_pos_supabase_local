import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute('/api/sales-channels/$channelId/orders')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          const url = new URL(request.url)
          const limit = Number(url.searchParams.get('limit') || '50')
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { listChannelOrdersServerFn } = await import(
            '@/modules/sales-channels/api/sales-channels-orders.api'
          )

          await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.orders.view',
            salesChannelId: params.channelId,
          })
          const res = await listChannelOrdersServerFn({
            data: { channelId: params.channelId, limit },
          })
          return jsonOk(res)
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
          const { salesChannelOrderImportService } = await import(
            '@/modules/sales-channels/services/sales-channel-order-import.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.orders.view',
            salesChannelId: params.channelId,
          })
          const res = await salesChannelOrderImportService.importOrder({
            companyId: ctx.companyId,
            channelId: params.channelId,
            order: body,
            actorEmployeeId: ctx.employeeId,
          })
          return jsonOk(res, res.isIdempotentReplay ? 200 : 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

