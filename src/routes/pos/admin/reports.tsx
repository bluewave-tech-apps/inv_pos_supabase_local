import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, BarChart3 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosReportsPanel } from '@/modules/pos/components/admin/PosReportsPanel'

export const Route = createFileRoute('/pos/admin/reports')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('pos:adminSeo.reportsTitle'),
      description: i18n.t('pos:adminSeo.reportsDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosAdminReportsPage,
})

function PosAdminReportsPage() {
  const { t } = useTranslation('pos')

  return (
    <ScreenGuard screenKey="pos.admin.reports">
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
                <BarChart3 className="h-5 w-5 text-primary" />
                {t('adminRoutes.reports.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('adminRoutes.reports.subtitle')}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/pos/admin/employee-performance">
                {t('adminRoutes.reports.employeePerformance')}
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/pos/admin/audit-logs">{t('adminRoutes.reports.auditLogs')}</Link>
            </Button>
          </div>
        </div>

        <PosReportsPanel />
      </div>
    </ScreenGuard>
  )
}

