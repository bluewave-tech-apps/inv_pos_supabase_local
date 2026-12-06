import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PromotionReportsView } from '@/modules/promotions/components/PromotionReportsView'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import { getPromotionReportServerFn } from '@/modules/promotions/api/reports.api'
import type { PromotionReportType } from '@/modules/promotions/services/promotion-reports.service'

export const Route = createFileRoute('/promotions/reports')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('promotions:meta.reportsTitle'),
      description: i18n.t('promotions:meta.reportsDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PromotionReportsRoute,
})

function PromotionReportsRoute() {
  const { t } = useTranslation('promotions')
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
          <h1 className="text-2xl font-bold tracking-tight">{t('reports.routeTitle')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('reports.routeSubtitle')}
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

