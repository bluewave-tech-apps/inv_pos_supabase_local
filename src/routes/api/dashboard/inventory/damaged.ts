import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/inventory/damaged')({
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
          requiredPermissions: ['dashboard.inventory.view', 'dashboard.inventory.damaged.view'],
          allowedStatuses: ['DAMAGED', 'QUARANTINED', 'EXPIRED', 'BLOCKED'],
          handler: async ({ ctx }) => {
            const res = await dashboardInventoryService.getDamaged(ctx)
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
