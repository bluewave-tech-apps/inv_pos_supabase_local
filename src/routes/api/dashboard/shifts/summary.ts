import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/shifts/summary')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardShiftsService } = await import(
          '@/modules/dashboard/services/dashboard-shifts.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.shifts.view'],
          handler: async ({ ctx }) => ({
            data: await dashboardShiftsService.getSummary(ctx),
          }),
        })(event)
      },
    },
  },
})
