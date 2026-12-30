import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/shifts/reconciliation')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { buildPaginationMeta } = await import(
          '@/modules/dashboard/utils/api-response'
        )
        const { dashboardShiftsService } = await import(
          '@/modules/dashboard/services/dashboard-shifts.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.shifts.view', 'dashboard.shifts.reconciliation.view'],
          handler: async ({ ctx }) => {
            const res = await dashboardShiftsService.getReconciliation(ctx)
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
