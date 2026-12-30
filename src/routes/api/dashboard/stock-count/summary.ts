import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/stock-count/summary')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardStockCountService } = await import(
          '@/modules/dashboard/services/dashboard-stock-count.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.stock_count.view'],
          handler: async ({ ctx }) => ({
            data: await dashboardStockCountService.getSummary(ctx),
          }),
        })(event)
      },
    },
  },
})
