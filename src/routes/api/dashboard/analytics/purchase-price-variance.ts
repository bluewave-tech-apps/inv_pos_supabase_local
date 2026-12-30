import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/analytics/purchase-price-variance')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardAnalyticsService, resolveRequestGranularity } = await import(
          '@/modules/dashboard/services/dashboard-analytics.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: [
            'dashboard.analytics.view',
            'dashboard.analytics.purchasing.view',
            'dashboard.analytics.financial.view',
          ],
          handler: async ({ request, ctx }) => ({
            data: await dashboardAnalyticsService.getPurchasePriceVariance(
              ctx,
              resolveRequestGranularity(request),
            ),
          }),
        })(event)
      },
    },
  },
})
