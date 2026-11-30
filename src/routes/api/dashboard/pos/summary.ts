import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/pos/summary')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardPosService } = await import(
          '@/modules/dashboard/services/dashboard-pos.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.pos.view'],
          handler: async ({ ctx }) => ({
            data: await dashboardPosService.getSummary(ctx),
          }),
        })(event)
      },
    },
  },
})
