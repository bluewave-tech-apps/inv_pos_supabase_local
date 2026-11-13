import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk, parseJsonBody } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/promotions/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { promotionManagementService } = await import(
            '@/modules/promotions/services/promotion-management.service'
          )
          const ctx = await getTenantContext()
          const result = await promotionManagementService.listPromotions({
            companyId: url.searchParams.get('companyId') ?? ctx.companyId.toString(),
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
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { promotionManagementService } = await import(
            '@/modules/promotions/services/promotion-management.service'
          )
          const ctx = await getTenantContext()
          const created = await promotionManagementService.createPromotion({
            ...(body as any),
            companyId: String(body.companyId ?? ctx.companyId),
            actorEmployeeId: body.actorEmployeeId ?? ctx.employeeId?.toString() ?? null,
          })
          return jsonOk(created, 201)
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

