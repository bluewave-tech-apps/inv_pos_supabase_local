import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosEmployeePerformancePanel } from '@/modules/pos/components/admin/PosEmployeePerformancePanel'

export const Route = createFileRoute('/pos/admin/employee-performance')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('pos:adminSeo.employeePerformanceTitle'),
      description: i18n.t('pos:adminSeo.employeePerformanceDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosEmployeePerformancePage,
})

function PosEmployeePerformancePage() {
  const { t } = useTranslation('pos')

  return (
    <ScreenGuard screenKey="pos.admin.employee_performance">
      <div className="mx-auto max-w-7xl space-y-6 p-6 print:max-w-none print:p-0 print:space-y-0">
        <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/admin">
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('adminRoutes.common.posDashboard')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <Users className="h-5 w-5 text-primary" />
                {t('adminRoutes.employeePerformance.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('adminRoutes.employeePerformance.subtitle')}
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/pos/admin/reports">
              {t('adminRoutes.employeePerformance.terminalSalesAndVariance')}
            </Link>
          </Button>
        </div>

        <PosEmployeePerformancePanel />
      </div>
    </ScreenGuard>
  )
}

