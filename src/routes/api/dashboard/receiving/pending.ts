import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/receiving/pending')({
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
          requiredPermissions: ['dashboard.receiving.view', 'dashboard.receiving.pending.view'],
          handler: async ({ ctx }) => {
            const res = await dashboardReceivingService.getPending(ctx)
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
