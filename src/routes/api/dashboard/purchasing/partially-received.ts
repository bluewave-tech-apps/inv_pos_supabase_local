import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/purchasing/partially-received')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { buildPaginationMeta } = await import(
          '@/modules/dashboard/utils/api-response'
        )
        const { dashboardPurchasingService } = await import(
          '@/modules/dashboard/services/dashboard-purchasing.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.purchasing.view', 'dashboard.purchasing.orders.view'],
          handler: async ({ ctx }) => {
            const res = await dashboardPurchasingService.listOrders(ctx, 'PARTIALLY_RECEIVED')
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
