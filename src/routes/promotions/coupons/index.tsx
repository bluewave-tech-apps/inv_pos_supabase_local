import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { CouponCodesTable } from '@/modules/promotions/components/CouponCodesTable'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import {
  disableCouponServerFn,
  listCouponsServerFn,
} from '@/modules/promotions/api/coupons.api'

export const Route = createFileRoute('/promotions/coupons/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('promotions:meta.couponsTitle'),
      description: i18n.t('promotions:meta.couponsDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: CouponsListRoute,
})

function CouponsListRoute() {
  const [coupons, setCoupons] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const load = async (search?: string) => {
    setLoading(true)
    try {
      const res = await listCouponsServerFn({ data: { companyId: '1', search } })
      setCoupons(res)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <ScreenGuard screenKey="promotions.coupons.codes">
      <div className="p-6 max-w-7xl mx-auto">
        <CouponCodesTable
          coupons={coupons}
          isLoading={loading}
          onSearch={(q) => load(q || undefined)}
          onDisable={async (couponId, reason) => {
            await disableCouponServerFn({ data: { companyId: '1', couponId, reason } })
            await load()
          }}
        />
      </div>
    </ScreenGuard>
  )
}

