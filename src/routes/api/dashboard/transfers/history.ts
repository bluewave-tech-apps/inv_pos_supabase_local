import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/transfers/history')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { buildPaginationMeta } = await import(
          '@/modules/dashboard/utils/api-response'
        )
        const { dashboardTransfersService } = await import(
          '@/modules/dashboard/services/dashboard-transfers.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.transfers.view'],
          allowedStatuses: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_PICKED', 'PICKED', 'PARTIALLY_DISPATCHED', 'IN_TRANSIT', 'PARTIALLY_RECEIVED', 'RECEIVED', 'UNDER_INVESTIGATION', 'COMPLETED', 'CANCELLED', 'REJECTED'],
          handler: async ({ ctx }) => {
            const res = await dashboardTransfersService.listTransfers(ctx, 'HISTORY')
            return {
              data: res.items,
              pagination: buildPaginationMeta(ctx.requestedFilters.page, ctx.requestedFilters.pageSize, res.total),
            }
          },
        })(event)
      },
    },
  },
})
