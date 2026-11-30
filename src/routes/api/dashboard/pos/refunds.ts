import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/pos/refunds')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { buildPaginationMeta } = await import(
          '@/modules/dashboard/utils/api-response'
        )
        const { dashboardPosService } = await import(
          '@/modules/dashboard/services/dashboard-pos.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.pos.view', 'dashboard.pos.refunds.view'],
          handler: async ({ ctx }) => {
            const res = await dashboardPosService.getRefunds(ctx)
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
