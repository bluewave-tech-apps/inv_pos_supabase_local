import { createFileRoute } from '@tanstack/react-router'
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute('/api/sales-channels/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelService } = await import(
            '@/modules/sales-channels/services/sales-channel.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.view',
          })

          const isInternalParam = url.searchParams.get('isInternal')
          const result = await salesChannelService.listChannels(ctx.companyId, {
            search: url.searchParams.get('search') ?? undefined,
            channelTypeCode: url.searchParams.get('channelTypeCode') ?? undefined,
            status: (url.searchParams.get('status') as never) ?? undefined,
            isInternal:
              isInternalParam === 'true'
                ? true
                : isInternalParam === 'false'
                  ? false
                  : undefined,
            page: url.searchParams.get('page')
              ? Number(url.searchParams.get('page'))
              : 1,
            pageSize: url.searchParams.get('pageSize')
              ? Number(url.searchParams.get('pageSize'))
              : 20,
          })

          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelService } = await import(
            '@/modules/sales-channels/services/sales-channel.service'
          )

          const requestedActive = body.status === 'ACTIVE'
          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: requestedActive
              ? 'sales_channels.activate'
              : 'sales_channels.create',
          })

          const channel = await salesChannelService.createChannel({
            companyId: ctx.companyId,
            actorEmployeeId: ctx.employeeId,
            authUserId: ctx.userId,
            enforceRbac: false,
            data: body,
          })

          return jsonCreated({ channel })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

