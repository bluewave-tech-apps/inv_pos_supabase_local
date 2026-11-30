import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/transfers/in-transit')({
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
          requiredPermissions: ['dashboard.transfers.view', 'dashboard.transfers.in_transit.view'],
          handler: async ({ ctx }) => {
            const res = await dashboardTransfersService.listTransfers(ctx, 'IN_TRANSIT')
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
