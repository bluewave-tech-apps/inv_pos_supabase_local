import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/products/$productId')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { NumericBigIntIdSchema } = await import(
          '@/modules/dashboard/schemas/dashboard-filters.schema'
        )
        const { dashboardProductsService } = await import(
          '@/modules/dashboard/services/dashboard-products.service'
        )
        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.products.view'],
          handler: async ({ params, ctx }) => {
            const productId = BigInt(NumericBigIntIdSchema.parse(params.productId))
            return {
              data: await dashboardProductsService.getProductDetail(ctx, productId),
            }
          },
        })(event)
      },
    },
  },
})
