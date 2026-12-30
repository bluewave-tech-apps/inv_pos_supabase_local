import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/overview/activity')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { buildPaginationMeta } = await import(
          '@/modules/dashboard/utils/api-response'
        )
        const { dashboardOverviewService } = await import(
          '@/modules/dashboard/services/dashboard-overview.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.activity.view'],
          handler: async ({ ctx }) => {
            const res = await dashboardOverviewService.getRecentActivity(ctx)
            return {
              data: res.items,
              pagination: buildPaginationMeta(
                ctx.requestedFilters.page,
                ctx.requestedFilters.pageSize,
                res.total,
              ),
            }
          },
        })(event)
      },
    },
  },
})
