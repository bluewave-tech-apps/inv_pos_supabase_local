import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/transfers/partial-receiving')({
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
          requiredPermissions: ['dashboard.transfers.view', 'dashboard.transfers.receiving.view'],
          handler: async ({ ctx }) => {
            const res = await dashboardTransfersService.listTransfers(ctx, 'PARTIAL_RECEIVING')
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
