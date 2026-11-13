import { createFileRoute } from '@tanstack/react-router'
import {
  jsonError,
  jsonOk,
} from '@/modules/sales-channels/utils/api-response'

export const Route = createFileRoute('/api/sales-channels/audit-logs')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { requireAuthorizedSalesChannelContext } = await import(
            '@/modules/sales-channels/utils/sales-channel-request-guard.server'
          )
          const { salesChannelAuditService } = await import(
            '@/modules/sales-channels/services/sales-channel-audit.service'
          )

          const channelId = url.searchParams.get('channelId') ?? undefined
          const ctx = await requireAuthorizedSalesChannelContext({
            requiredPermission: 'sales_channels.audit_logs.view',
            salesChannelId: channelId ?? null,
          })

          const page = url.searchParams.get('page') ? Number(url.searchParams.get('page')) : 1
          const pageSize = url.searchParams.get('pageSize') ? Number(url.searchParams.get('pageSize')) : 50

          const result = await salesChannelAuditService.queryLogs(
            ctx.companyId,
            {
              channelId,
              entityType: url.searchParams.get('entityType') ?? undefined,
              action: url.searchParams.get('action') ?? undefined,
              actorEmployeeId: url.searchParams.get('actorEmployeeId') ?? undefined,
              fromDate: url.searchParams.get('fromDate') ?? undefined,
              toDate: url.searchParams.get('toDate') ?? undefined,
              page,
              pageSize,
            },
            ctx.scope
          )

          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})
