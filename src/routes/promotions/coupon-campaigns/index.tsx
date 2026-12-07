import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { CouponCampaignsTable } from '@/modules/promotions/components/CouponCampaignsTable'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import {
  generateBulkCouponsServerFn,
  listCouponCampaignsServerFn,
} from '@/modules/promotions/api/coupons.api'

export const Route = createFileRoute('/promotions/coupon-campaigns/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('promotions:meta.campaignsTitle'),
      description: i18n.t('promotions:meta.campaignsDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: CouponCampaignsRoute,
})

function CouponCampaignsRoute() {
  const [campaigns, setCampaigns] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try {
      const res = await listCouponCampaignsServerFn({ data: { companyId: '1' } })
      setCampaigns(res)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <ScreenGuard screenKey="promotions.coupons.campaigns">
      <div className="p-6 max-w-7xl mx-auto">
        <CouponCampaignsTable
          campaigns={campaigns}
          isLoading={loading}
          onGenerateMore={async (campaignId, count) => {
            await generateBulkCouponsServerFn({
              data: { companyId: '1', campaignId, count },
            })
            await load()
          }}
        />
      </div>
    </ScreenGuard>
  )
}

