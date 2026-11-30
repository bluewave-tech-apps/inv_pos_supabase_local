import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/inventory/movements')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { buildPaginationMeta } = await import(
          '@/modules/dashboard/utils/api-response'
        )
        const { dashboardInventoryService } = await import(
          '@/modules/dashboard/services/dashboard-inventory.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.inventory.view', 'dashboard.inventory.movements.view'],
          handler: async ({ ctx }) => {
            const res = await dashboardInventoryService.getMovements(ctx)
            return {
              data: res.items,
              pagination: buildPaginationMeta(ctx.requestedFilters.page, ctx.requestedFilters.pageSize, res.total),
            }
          },
        })(event)
      },
    },
  },
})
