import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/overview/summary')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardOverviewService } = await import(
          '@/modules/dashboard/services/dashboard-overview.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.overview.view'],
          handler: async ({ ctx }) => ({
            data: await dashboardOverviewService.getSummary(ctx),
          }),
        })(event)
      },
    },
  },
})
