import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/analytics/transfer-lead-time')({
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
          ],
          handler: async ({ ctx }) => ({
            data: await dashboardAnalyticsService.getTransferLeadTime(ctx),
          }),
        })(event)
      },
    },
  },
})
