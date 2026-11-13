import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute(
  '/api/sales-channels/$channelId/payment-methods'
)({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelPaymentService } = await import(
            '@/modules/sales-channels/services/sales-channel-payment.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.payments.view',
            salesChannelId: params.channelId,
          })

          const [catalog, channelMethods] = await Promise.all([
            salesChannelPaymentService.listPaymentMethodCatalog(ctx.companyId, true),
            salesChannelPaymentService.listChannelPaymentMethods(
              ctx.companyId,
              params.channelId
            ),
          ])
          return jsonOk({ catalog, items: channelMethods })
        } catch (err) {
          return jsonError(err)
        }
      },
      PUT: async ({ request, params }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelPaymentService } = await import(
            '@/modules/sales-channels/services/sales-channel-payment.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.payments.manage',
            salesChannelId: params.channelId,
          })

          const items = await salesChannelPaymentService.configureChannelPaymentMethods({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: { ...body, channelId: params.channelId },
          })
          return jsonOk({ items })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

