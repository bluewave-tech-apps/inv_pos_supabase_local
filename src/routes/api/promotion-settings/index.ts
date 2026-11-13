import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotion-settings/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { authorizePromotionOperation } = await import(
            '@/modules/promotions/services/promotion-auth.service'
          )
          const { promotionSettingsService } = await import(
            '@/modules/promotions/services/promotion-settings.service'
          )
          const ctx = await getTenantContext()
          await authorizePromotionOperation({
            permission: 'promotions.settings.view',
            employeeId: ctx.employeeId?.toString() ?? null,
          })
          const res = await promotionSettingsService.getSettings(
            url.searchParams.get('companyId') ?? ctx.companyId.toString()
          )
          return jsonOk(res)
        } catch (err) {
          return jsonError(err)
        }
      },
      PATCH: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { promotionSettingsService } = await import(
            '@/modules/promotions/services/promotion-settings.service'
          )
          const ctx = await getTenantContext()
          const res = await promotionSettingsService.updateSettings(
            String(body.companyId ?? ctx.companyId),
            body.actorEmployeeId ?? ctx.employeeId?.toString() ?? null,
            body
          )
          return jsonOk(res)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

