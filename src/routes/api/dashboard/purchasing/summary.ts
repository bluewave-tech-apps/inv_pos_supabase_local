import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/purchasing/summary')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardPurchasingService } = await import(
          '@/modules/dashboard/services/dashboard-purchasing.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.purchasing.view'],
          handler: async ({ ctx }) => ({
            data: await dashboardPurchasingService.getSummary(ctx),
          }),
        })(event)
      },
    },
  },
})
