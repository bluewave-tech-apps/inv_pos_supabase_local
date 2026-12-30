import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/analytics/inventory-turnover')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardAnalyticsService } = await import(
          '@/modules/dashboard/services/dashboard-analytics.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: [
            'dashboard.analytics.view',
            'dashboard.analytics.inventory.view',
            'dashboard.analytics.financial.view',
          ],
          handler: async ({ ctx }) => ({
            data: await dashboardAnalyticsService.getInventoryTurnover(ctx),
          }),
        })(event)
      },
    },
  },
})
