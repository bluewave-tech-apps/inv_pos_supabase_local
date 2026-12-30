import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/notifications/$notificationId')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { UuidIdSchema } = await import(
          '@/modules/dashboard/schemas/dashboard-filters.schema'
        )
        const { dashboardNotificationsService } = await import(
          '@/modules/dashboard/services/dashboard-notifications.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.notifications.view'],
          handler: async ({ params, ctx }) => {
            const notificationId = UuidIdSchema.parse(params.notificationId)
            return {
              data: await dashboardNotificationsService.getById(ctx, notificationId),
            }
          },
        })(event)
      },
    },
  },
})
