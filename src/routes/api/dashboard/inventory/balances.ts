import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/inventory/balances')({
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
          requiredPermissions: ['dashboard.inventory.view', 'dashboard.inventory.balances.view'],
          allowedSortFields: ['product_name', 'sku', 'warehouse_name', 'on_hand_quantity', 'available_quantity', 'reserved_quantity', 'valuation_amount'],
          handler: async ({ ctx }) => {
            const res = await dashboardInventoryService.getBalances(ctx, 'ALL')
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
