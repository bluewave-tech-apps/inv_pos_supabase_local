import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/notifications/read-all')({
  server: {
    handlers: {
      POST: async (event) => {
        const { createDashboardPostHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardNotificationsService } = await import(
          '@/modules/dashboard/services/dashboard-notifications.service'
        )
        return createDashboardPostHandler({
          requiredPermissions: ['dashboard.notifications.view', 'dashboard.notifications.read'],
          handler: async ({ ctx }) => ({
            data: await dashboardNotificationsService.markAllRead(ctx),
          }),
        })(event)
      },
    },
  },
})
