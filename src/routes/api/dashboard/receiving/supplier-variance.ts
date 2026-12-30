import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/receiving/supplier-variance')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardReceivingService } = await import(
          '@/modules/dashboard/services/dashboard-receiving.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.receiving.view', 'dashboard.receiving.discrepancies.view'],
          handler: async ({ ctx }) => ({
            data: await dashboardReceivingService.getSupplierVariance(ctx),
          }),
        })(event)
      },
    },
  },
})
