import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/export/')({
  server: {
    handlers: {
      POST: async (event) => {
        const { defaultSecurityHeaders } = await import('@/lib/security/headers')
        const { createDashboardPostHandler } = await import(
          '@/modules/dashboard/security/dashboard-route-handler.server'
        )
        const { DashboardExportBodySchema } = await import(
          '@/modules/dashboard/schemas/dashboard-export.schema'
        )
        const { dashboardExportService } = await import(
          '@/modules/dashboard/export/dashboard-export.service'
        )

        return createDashboardPostHandler({
          requiredPermissions: ['dashboard.export'],
          bodySchema: DashboardExportBodySchema,
          extractScopeFilters: (body) => ({
            branchId: body.filters?.branch_id ?? null,
            warehouseId: body.filters?.warehouse_id ?? null,
          }),
          handler: async ({ body, ctx }) => {
            const outcome = await dashboardExportService.createExport(ctx, body)

            if (outcome.kind === 'async') {
              return {
                status: 202,
                data: outcome,
              }
            }

            const bodyPayload =
              typeof outcome.body === 'string'
                ? outcome.body
                : new Uint8Array(outcome.body)

            return new Response(bodyPayload, {
              status: 200,
              headers: {
                ...defaultSecurityHeaders,
                'Cache-Control': 'no-store',
                'Content-Type': outcome.mimeType,
                'Content-Disposition': `attachment; filename="${outcome.fileName}"`,
              },
            })
          },
        })(event)
      },
    },
  },
})
