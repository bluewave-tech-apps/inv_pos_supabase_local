import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/$promotionId/versions')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { promotionVersioningService } = await import(
            '@/modules/promotions/services/promotion-versioning.service'
          )
          const ctx = await getTenantContext()
          const versions = await promotionVersioningService.listVersions(
            ctx.companyId.toString(),
            params.promotionId
          )
          return jsonOk({ items: versions })
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ params, request }) => {
        try {
          const body = await parseJsonBody(request)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { promotionVersioningService } = await import(
            '@/modules/promotions/services/promotion-versioning.service'
          )
          const ctx = await getTenantContext()
          const version = await promotionVersioningService.createNewVersion({
            companyId: String(body.companyId ?? ctx.companyId),
            promotionId: params.promotionId,
            sourceVersionId: body.sourceVersionId ?? null,
            notes: body.notes ?? null,
            actorEmployeeId: body.actorEmployeeId ?? ctx.employeeId?.toString() ?? null,
          })
          return jsonOk(version, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

