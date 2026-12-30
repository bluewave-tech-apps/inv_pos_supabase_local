import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionManagementService } = await import(
            '@/modules/promotions/services/promotion-management.service'
          )
          const ctx = await requireAuthorizedPromotionContext('promotions.promotion.view', request)
          const result = await promotionManagementService.listPromotions({
            companyId: ctx.companyId.toString(),
            status: (url.searchParams.get('status') as any) ?? undefined,
            promotionType: (url.searchParams.get('promotionType') as any) ?? undefined,
            search: url.searchParams.get('search') ?? undefined,
            page: Number(url.searchParams.get('page') ?? '1'),
            pageSize: Number(url.searchParams.get('pageSize') ?? '25'),
          })
          return jsonOk(result)
        } catch (err) {
          return jsonError(err)
        }
      },
      POST: async ({ request }) => {
        try {
          const body = await parseJsonBody(request)
          const { requireAuthorizedPromotionContext } = await import(
            '@/modules/promotions/utils/promotion-request-guard.server'
          )
          const { promotionManagementService } = await import(
            '@/modules/promotions/services/promotion-management.service'
          )
          const ctx = await requireAuthorizedPromotionContext('promotions.promotion.create', request)
          const created = await promotionManagementService.createPromotion({
            ...(body as any),
            companyId: ctx.companyId.toString(),
            actorEmployeeId: ctx.employeeId > 0n ? ctx.employeeId.toString() : null,
          })
          return jsonOk(created, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

