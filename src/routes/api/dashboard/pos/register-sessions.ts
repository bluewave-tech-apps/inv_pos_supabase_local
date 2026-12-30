import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/pos/register-sessions')({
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
          requiredPermissions: ['dashboard.pos.view', 'dashboard.pos.sessions.view'],
          allowedStatuses: ['OPEN', 'CLOSING', 'CLOSED', 'PENDING_VARIANCE_APPROVAL', 'RECONCILED', 'FORCE_CLOSED'],
          handler: async ({ ctx }) => {
            const res = await dashboardPosService.listRegisterSessions(ctx, 'ALL')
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
