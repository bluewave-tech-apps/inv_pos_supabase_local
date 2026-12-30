import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/analytics/dead-stock')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardAnalyticsService, resolveLookbackDays } = await import(
          '@/modules/dashboard/services/dashboard-analytics.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: [
            'dashboard.analytics.view',
            'dashboard.analytics.inventory.view',
          ],
          handler: async ({ request, ctx }) => ({
            data: await dashboardAnalyticsService.getDeadStock(
              ctx,
              resolveLookbackDays(request, 90),
            ),
          }),
        })(event)
      },
    },
  },
})
