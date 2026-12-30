import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/stock-count/variances')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { buildPaginationMeta } = await import(
          '@/modules/dashboard/utils/api-response'
        )
        const { dashboardStockCountService } = await import(
          '@/modules/dashboard/services/dashboard-stock-count.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.stock_count.view', 'dashboard.stock_count.variances.view'],
          handler: async ({ ctx }) => {
            const res = await dashboardStockCountService.getVariances(ctx)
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
