import { createFileRoute } from '@tanstack/react-router'
import { jsonError, jsonOk } from '@/modules/promotions/utils/api-response'

export const Route = createFileRoute('/api/coupons/')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url)
          const { getTenantContext } = await import('@/modules/products/api/tenant-context.server')
          const { couponLifecycleService } = await import('@/modules/promotions/services/coupon-lifecycle.service')
          const ctx = await getTenantContext()
          const items = await couponLifecycleService.listCoupons(
            url.searchParams.get('companyId') ?? ctx.companyId.toString(),
            url.searchParams.get('search') ?? undefined,
            url.searchParams.get('status') ?? undefined
          )
          return jsonOk({ items })
        } catch (err) {
          return jsonError(err)
        }
      },
    },
  },
})

