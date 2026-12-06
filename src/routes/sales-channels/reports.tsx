import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, BarChart3, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { SalesChannelErrorFallback } from '@/modules/sales-channels/components/SalesChannelErrorBoundary'
import { ChannelDashboardKPIs } from '@/modules/sales-channels/components/reports/ChannelDashboardKPIs'
import { ChannelComparisonCharts } from '@/modules/sales-channels/components/reports/ChannelComparisonCharts'
import { ChannelReportsWorkspace } from '@/modules/sales-channels/components/reports/ChannelReportsWorkspace'
import {
  getSalesChannelDashboardKPIsServerFn,
  getSalesChannelPerformanceReportServerFn,
  getSalesChannelProfitabilityReportServerFn,
  getSalesChannelSyncHealthReportServerFn,
  getSalesChannelTopProductsServerFn,
} from '@/modules/sales-channels/api/sales-channels-reports.api'

export const Route = createFileRoute('/sales-channels/reports')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('sales-channels:seo.reportsTitle'),
      description: i18n.t('sales-channels:seo.reportsDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <SalesChannelErrorFallback error={error as Error} reset={reset} />
  ),
  component: SalesChannelReportsRoute,
})

function SalesChannelReportsRoute() {
  const { t } = useTranslation('sales-channels')
  const queryClient = useQueryClient()
  const [groupBy, setGroupBy] = useState<'CHANNEL' | 'DAY' | 'PRODUCT' | 'BRANCH' | 'WAREHOUSE'>('CHANNEL')

  const kpisQuery = useQuery({
    queryKey: ['sales-channels', 'reports', 'kpis'],
    queryFn: () => getSalesChannelDashboardKPIsServerFn({ data: {} }),
  })

  const performanceQuery = useQuery({
    queryKey: ['sales-channels', 'reports', 'performance', { groupBy }],
    queryFn: () => getSalesChannelPerformanceReportServerFn({ data: { groupBy } }),
  })

  const topProductsQuery = useQuery({
    queryKey: ['sales-channels', 'reports', 'top-products'],
    queryFn: () => getSalesChannelTopProductsServerFn({ data: { limit: 10 } }),
  })

  const profitabilityQuery = useQuery({
    queryKey: ['sales-channels', 'reports', 'profitability'],
    queryFn: () => getSalesChannelProfitabilityReportServerFn({ data: {} }),
  })

  const syncHealthQuery = useQuery({
    queryKey: ['sales-channels', 'reports', 'sync-health'],
    queryFn: () => getSalesChannelSyncHealthReportServerFn({ data: {} }),
  })

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ['sales-channels', 'reports'] })
  }

  const isLoading =
    kpisQuery.isLoading ||
    performanceQuery.isLoading ||
    topProductsQuery.isLoading ||
    profitabilityQuery.isLoading

  return (
    <ScreenGuard screenKey="sales_channels.reports">
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <Link to="/sales-channels">
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                <BarChart3 className="w-6 h-6 text-primary" />
                {t('routes.reports.heading')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('routes.reports.subheading')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isLoading}
              className="gap-1.5 text-xs h-8"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              {t('reports.actions.refresh')}
            </Button>
          </div>
        </div>

        {/* 1. Dashboard Executive KPIs */}
        <ChannelDashboardKPIs kpis={kpisQuery.data} isLoading={kpisQuery.isLoading} />

        {/* 2. Comparative Charts & Top Products */}
        <ChannelComparisonCharts
          rows={performanceQuery.data?.rows ?? []}
          topProducts={topProductsQuery.data ?? []}
          groupBy={groupBy}
        />

        {/* 3. Detailed Multi-Tab Reporting Workspace (Sales, Profitability, Sync Health) */}
        <ChannelReportsWorkspace
          summary={performanceQuery.data}
          profitability={profitabilityQuery.data ?? []}
          syncHealth={syncHealthQuery.data ?? []}
          groupBy={groupBy}
          onGroupByChange={setGroupBy}
          onRefresh={handleRefresh}
          isLoading={isLoading}
        />
      </div>
    </ScreenGuard>
  )
}
