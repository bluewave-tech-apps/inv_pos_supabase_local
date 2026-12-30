import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/pos/terminals')({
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
          requiredPermissions: ['dashboard.pos.view', 'dashboard.pos.terminals.view'],
          handler: async ({ ctx }) => {
            const res = await dashboardPosService.getTerminals(ctx)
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
