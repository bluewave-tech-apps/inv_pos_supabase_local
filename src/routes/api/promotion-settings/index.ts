import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotion-settings/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionSettingsService } = await import(
            '@/modules/promotions/services/promotion-settings.service'
          )
          const ctx = await requireAuthorizedPromotionContext('promotions.settings.view', request)
          const res = await promotionSettingsService.getSettings(ctx.companyId.toString())
          return jsonOk(res)
        } catch (err) {
          return jsonError(err)
        }
      },
      PATCH: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionSettingsService } = await import(
            '@/modules/promotions/services/promotion-settings.service'
          )
          const ctx = await requireAuthorizedPromotionContext('promotions.settings.manage', request)
          const res = await promotionSettingsService.updateSettings(
            ctx.companyId.toString(),
            ctx.employeeId > 0n ? ctx.employeeId.toString() : null,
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

