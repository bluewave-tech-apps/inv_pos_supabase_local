import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/export/$exportId/status')({
  server: {
    handlers: {
      GET: async (event) => {
        const { createDashboardGetHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { UuidIdSchema } = await import(
          '@/modules/dashboard/schemas/dashboard-filters.schema'
        )
        const { dashboardExportService } = await import(
          '@/modules/dashboard/export/dashboard-export.service'
        )

        return createDashboardGetHandler({
          requiredPermissions: ['dashboard.export'],
          handler: async ({ params, ctx }) => {
            const exportId = UuidIdSchema.parse(params.exportId)
            return {
              data: await dashboardExportService.getExportStatus(ctx, exportId),
            }
          },
        })(event)
      },
    },
  },
})
