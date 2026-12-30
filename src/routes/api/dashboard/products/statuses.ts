import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/products/statuses')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { buildPaginationMeta } = await import(
          '@/modules/dashboard/utils/api-response'
        )
        const { dashboardProductsService } = await import(
          '@/modules/dashboard/services/dashboard-products.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.products.view', 'dashboard.products.status.view'],
          allowedStatuses: ['DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'INACTIVE', 'ARCHIVED', 'REJECTED'],
          handler: async ({ ctx }) => {
            const res = await dashboardProductsService.getStatuses(ctx)
            return {
              data: {
                distribution: res.distribution,
                items: res.items,
              },
              pagination: buildPaginationMeta(ctx.requestedFilters.page, ctx.requestedFilters.pageSize, res.total),
            }
          },
        })(event)
      },
    },
  },
})
