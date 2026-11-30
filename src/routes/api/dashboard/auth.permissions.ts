import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/dashboard/auth/permissions')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { dashboardJsonError, dashboardJsonOk } = await import(
          '@/modules/dashboard/utils/api-response'
        )
        try {
          const { requireDashboardAuth } = await import(
            '@/modules/dashboard/security/auth-context.server'
          )
          const { dashboardPermissionMetadataService } = await import(
            '@/modules/dashboard/permissions/permission-metadata.service'
          )

          const auth = await requireDashboardAuth(request)
          const metadata =
            await dashboardPermissionMetadataService.getAuthorizationMetadata(auth)

          return dashboardJsonOk(metadata)
        } catch (error) {
          return dashboardJsonError(error)
        }
      },
    },
  },
})
