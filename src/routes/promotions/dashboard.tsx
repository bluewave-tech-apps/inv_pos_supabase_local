import React, { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { Button } from '@/components/ui/button'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PromotionDashboardView } from '@/modules/promotions/components/PromotionDashboardView'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'
import { getPromotionDashboardKpisServerFn } from '@/modules/promotions/api/reports.api'

export const Route = createFileRoute('/promotions/dashboard')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Promotions Analytics Dashboard',
      description: 'Live promotion KPIs, attributed revenue, redemptions, and channel performance.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PromotionDashboardRoute,
})

function PromotionDashboardRoute() {
  const [kpis, setKpis] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    getPromotionDashboardKpisServerFn({ data: { companyId: '1' } })
      .then((res) => setKpis(res))
      .finally(() => setLoading(false))
  }, [])

  return (
    <ScreenGuard screenKey="promotions.analytics.dashboard">
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Promotions Analytics Dashboard</h1>
            <p className="text-sm text-muted-foreground">
              Real-time promotion utilization, discount impact, and multi-channel metrics.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/promotions/simulator">
              <Button variant="outline" size="sm">Open Simulator</Button>
            </Link>
            <Link to="/promotions/reports">
              <Button size="sm">View All 10 Reports</Button>
            </Link>
          </div>
        </div>

        <PromotionDashboardView kpis={kpis} loading={loading} />
      </div>
    </ScreenGuard>
  )
}

