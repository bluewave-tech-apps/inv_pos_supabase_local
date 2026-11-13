import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { CouponDetailsTabs } from '@/modules/promotions/components/CouponDetailsTabs'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import { getCouponDetailServerFn } from '@/modules/promotions/api/coupons.api'

export const Route = createFileRoute('/promotions/coupons/$couponId')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Coupon Ledger Detail',
      description: 'Inspect individual coupon reservations and redemption history.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: CouponDetailRoute,
})

function CouponDetailRoute() {
  const { couponId } = Route.useParams()
  const [coupon, setCoupon] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    getCouponDetailServerFn({ data: { companyId: '1', couponId } })
      .then(setCoupon)
      .finally(() => setLoading(false))
  }, [couponId])

  return (
    <ScreenGuard screenKey="promotions.coupons.detail">
      <div className="p-6 max-w-5xl mx-auto">
        {loading ? (
          <div className="text-sm text-muted-foreground">Loading coupon detail...</div>
        ) : coupon ? (
          <CouponDetailsTabs coupon={coupon} />
        ) : (
          <div className="text-sm text-destructive">Coupon not found.</div>
        )}
      </div>
    </ScreenGuard>
  )
}

