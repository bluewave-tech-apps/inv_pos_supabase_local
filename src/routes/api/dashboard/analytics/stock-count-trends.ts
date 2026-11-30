import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/analytics/stock-count-trends')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardAnalyticsService, resolveRequestGranularity } = await import(
          '@/modules/dashboard/services/dashboard-analytics.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: [
            'dashboard.analytics.view',
            'dashboard.analytics.stock_accuracy.view',
          ],
          handler: async ({ request, ctx }) => ({
            data: await dashboardAnalyticsService.getStockCountTrends(
              ctx,
              resolveRequestGranularity(request),
            ),
          }),
        })(event)
      },
    },
  },
})
