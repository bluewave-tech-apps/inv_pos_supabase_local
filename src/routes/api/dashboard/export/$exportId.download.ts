import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/export/$exportId/download')({
  server: {
    handlers: {
      GET: async (event) => {
        const { defaultSecurityHeaders } = await import('@/lib/security/headers')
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
            const file = await dashboardExportService.downloadExport(ctx, exportId)
            const bodyPayload =
              typeof file.body === 'string'
                ? file.body
                : new Uint8Array(file.body)

            return new Response(bodyPayload, {
              status: 200,
              headers: {
                ...defaultSecurityHeaders,
                'Cache-Control': 'no-store',
                'Content-Type': file.mimeType,
                'Content-Disposition': `attachment; filename="${file.fileName}"`,
              },
            })
          },
        })(event)
      },
    },
  },
})
