import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/receiving/history')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { buildPaginationMeta } = await import(
          '@/modules/dashboard/utils/api-response'
        )
        const { dashboardReceivingService } = await import(
          '@/modules/dashboard/services/dashboard-receiving.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.receiving.view', 'dashboard.receiving.history.view'],
          handler: async ({ ctx }) => {
            const res = await dashboardReceivingService.getHistory(ctx)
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
