import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/products/slow-moving')({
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
          requiredPermissions: ['dashboard.products.view', 'dashboard.products.movement.view'],
          handler: async ({ request, ctx }) => {
            const days = Number(new URL(request.url).searchParams.get('lookback_days') ?? '30')
            const lookback = Number.isFinite(days) && days >= 1 && days <= 366 ? Math.floor(days) : 30
            const res = await dashboardProductsService.getMovementRanking(ctx, 'SLOW_MOVING', lookback)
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
