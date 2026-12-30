import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/notifications/summary')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardNotificationsService } = await import(
          '@/modules/dashboard/services/dashboard-notifications.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.notifications.view'],
          handler: async ({ ctx }) => ({
            data: await dashboardNotificationsService.getSummary(ctx),
          }),
        })(event)
      },
    },
  },
})
