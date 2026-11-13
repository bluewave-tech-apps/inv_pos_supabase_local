import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/sales-channels/utils/api-response'
import { prisma } from '@/lib/db/prisma'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/webhooks/orders'
)({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        try {
          const rawBody = await request.text()
          const headers: Record<string, string | undefined> = {}
          request.headers.forEach((value, key) => {
            headers[key.toLowerCase()] = value
          })

          const channel = await prisma.salesChannel.findFirst({
            where: { id: params.channelId, deactivatedAt: null },
            select: { id: true, companyId: true, status: true },
          })
          if (!channel) {
            return jsonError(new Error(`Sales channel ${params.channelId} not found`), 404)
          }

          const { salesChannelOrderImportService } = await import(
            '@/modules/sales-channels/services/sales-channel-order-import.service'
          )
          const { marketplaceConnectorRegistry } = await import(
            '@/modules/sales-channels/adapters/marketplace-adapter'
          )

          const provider = (headers['x-provider'] ?? 'CUSTOM_WEBHOOK').toUpperCase()

          // Constant-time HMAC-SHA256 signature verification & replay check
          const isValid = await salesChannelOrderImportService.verifyWebhook({
            rawBody,
            headers,
            channelId: channel.id,
            companyId: channel.companyId,
            provider,
          })

          if (!isValid) {
            return jsonError(new Error('Invalid webhook signature or expired timestamp'), 401)
          }

          const adapter = marketplaceConnectorRegistry.getAdapter(provider)
          const parsedOrder = adapter.parseWebhookOrder(rawBody)

          const importRes = await salesChannelOrderImportService.importOrder({
            companyId: channel.companyId,
            channelId: channel.id,
            order: parsedOrder,
            rawBody,
          })

          return jsonOk(
            {
              success: true,
              salesOrderId: importRes.order.id,
              orderNumber: importRes.order.orderNumber,
              externalOrderId: importRes.externalOrderId,
              isIdempotentReplay: importRes.isIdempotentReplay,
            },
            importRes.isIdempotentReplay ? 200 : 201
          )
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

