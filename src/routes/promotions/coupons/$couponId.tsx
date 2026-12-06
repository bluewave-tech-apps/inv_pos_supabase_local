import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { CouponDetailsTabs } from '@/modules/promotions/components/CouponDetailsTabs'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import { getCouponDetailServerFn } from '@/modules/promotions/api/coupons.api'

export const Route = createFileRoute('/promotions/coupons/$couponId')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('promotions:meta.couponDetailTitle'),
      description: i18n.t('promotions:meta.couponDetailDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: CouponDetailRoute,
})

function CouponDetailRoute() {
  const { t } = useTranslation('promotions')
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
          <div className="text-sm text-muted-foreground">{t('coupons.loadingDetail')}</div>
        ) : coupon ? (
          <CouponDetailsTabs coupon={coupon} />
        ) : (
          <div className="text-sm text-destructive">{t('coupons.notFound')}</div>
        )}
      </div>
    </ScreenGuard>
  )
}

