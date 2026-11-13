import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { CouponCampaignWizard } from '@/modules/promotions/components/CouponCampaignWizard'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import { listPromotionsServerFn } from '@/modules/promotions/api/promotions.api'

export const Route = createFileRoute('/promotions/coupon-campaigns/create')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Create Coupon Campaign',
      description: 'Configure bulk or customer-specific coupon batches.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: CreateCouponCampaignRoute,
})

function CreateCouponCampaignRoute() {
  const [promotions, setPromotions] = useState<any[]>([])

  useEffect(() => {
    listPromotionsServerFn({ data: { companyId: '1', pageSize: 100 } }).then((res) =>
      setPromotions(res.items ?? [])
    )
  }, [])

  return (
    <ScreenGuard screenKey="promotions.coupons.campaign_create">
      <div className="p-6">
        <CouponCampaignWizard promotions={promotions} />
      </div>
    </ScreenGuard>
  )
}

