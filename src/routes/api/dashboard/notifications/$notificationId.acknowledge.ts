import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/notifications/$notificationId/acknowledge')({
  server: {
    handlers: {
      POST: async (event) => {
        const { createDashboardPostHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { UuidIdSchema } = await import(
          '@/modules/dashboard/schemas/dashboard-filters.schema'
        )
        const { dashboardNotificationsService } = await import(
          '@/modules/dashboard/services/dashboard-notifications.service'
        )
        return createDashboardPostHandler({
          requiredPermissions: ['dashboard.notifications.view', 'dashboard.notifications.acknowledge'],
          handler: async ({ params, ctx }) => {
            const notificationId = UuidIdSchema.parse(params.notificationId)
            return {
              data: await dashboardNotificationsService.acknowledge(ctx, notificationId),
            }
          },
        })(event)
      },
    },
  },
})
