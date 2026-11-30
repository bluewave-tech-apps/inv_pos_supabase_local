import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/stock-count/$countId')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { UuidIdSchema } = await import(
          '@/modules/dashboard/schemas/dashboard-filters.schema'
        )
        const { dashboardStockCountService } = await import(
          '@/modules/dashboard/services/dashboard-stock-count.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.stock_count.view', 'dashboard.stock_count.progress.view'],
          handler: async ({ params, ctx }) => {
            const countId = UuidIdSchema.parse(params.countId)
            return {
              data: await dashboardStockCountService.getSessionDetail(ctx, countId),
            }
          },
        })(event)
      },
    },
  },
})
