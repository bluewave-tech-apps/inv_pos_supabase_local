import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/products/catalog-health')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { dashboardProductsService } = await import(
          '@/modules/dashboard/services/dashboard-products.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.products.view', 'dashboard.products.catalog_health.view'],
          handler: async ({ ctx }) => ({
            data: await dashboardProductsService.getCatalogHealth(ctx),
          }),
        })(event)
      },
    },
  },
})
