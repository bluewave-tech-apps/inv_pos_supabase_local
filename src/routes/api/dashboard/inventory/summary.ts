import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/inventory/summary')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardInventoryService } = await import(
          '@/modules/dashboard/services/dashboard-inventory.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.inventory.view'],
          handler: async ({ ctx }) => ({
            data: await dashboardInventoryService.getSummary(ctx),
          }),
        })(event)
      },
    },
  },
})
