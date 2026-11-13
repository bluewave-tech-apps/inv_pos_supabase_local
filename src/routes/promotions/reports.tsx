import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PromotionReportsView } from '@/modules/promotions/components/PromotionReportsView'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import { getPromotionReportServerFn } from '@/modules/promotions/api/reports.api'
import type { PromotionReportType } from '@/modules/promotions/services/promotion-reports.service'

export const Route = createFileRoute('/promotions/reports')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Promotion & Coupon Reports',
      description: '10 transaction-backed promotion, coupon, ROI, gift movement, and expiration reports.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PromotionReportsRoute,
})

function PromotionReportsRoute() {
  const [reportType, setReportType] = useState<PromotionReportType>('PROMOTION_PERFORMANCE')
  const [report, setReport] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    getPromotionReportServerFn({ data: { companyId: '1', reportType } })
      .then((res) => setReport(res))
      .finally(() => setLoading(false))
  }, [reportType])

  return (
    <ScreenGuard screenKey="promotions.analytics.reports">
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Promotion & Coupon Reports</h1>
          <p className="text-sm text-muted-foreground">
            Auditable financial, discount, ROI, gift inventory, and coupon utilization reporting.
          </p>
        </div>

        <PromotionReportsView
          reportType={reportType}
          onReportTypeChange={setReportType}
          report={report}
          loading={loading}
        />
      </div>
    </ScreenGuard>
  )
}

