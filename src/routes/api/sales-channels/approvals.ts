import { createFileRoute } from '@tanstack/react-router'
import {
  jsonCreated,
  jsonError,
  jsonOk,
  parseJsonBody,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute('/api/sales-channels/approvals')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelApprovalService } = await import(
            '@/modules/sales-channels/services/sales-channel-approval.service'
          )

          const channelId = url.searchParams.get('channelId') ?? undefined
          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.view',
            salesChannelId: channelId ?? null,
          })

          const result = await salesChannelApprovalService.listApprovalRequests(
            ctx.companyId,
            {
              channelId,
              status: (url.searchParams.get('status') as never) ?? undefined,
              operationType:
                (url.searchParams.get('operationType') as never) ?? undefined,
              page: url.searchParams.get('page')
                ? Number(url.searchParams.get('page'))
                : 1,
              pageSize: url.searchParams.get('pageSize')
                ? Number(url.searchParams.get('pageSize'))
                : 25,
            }
          )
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
          const { salesChannelApprovalService } = await import(
            '@/modules/sales-channels/services/sales-channel-approval.service'
          )

          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.update',
            salesChannelId:
              typeof body.channelId === 'string' ? body.channelId : null,
          })

          const approval = await salesChannelApprovalService.createPendingApprovalRequest(
            {
              companyId: ctx.companyId,
              requestedByEmployeeId: ctx.employeeId,
              authUserId: ctx.userId,
              enforceRbac: true,
              data: body,
            }
          )
          return jsonCreated({ approval })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

