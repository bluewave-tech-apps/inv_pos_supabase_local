import React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { LayoutDashboard } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosDashboardPanel } from '@/modules/pos/components/admin/PosDashboardPanel'

export const Route = createFileRoute('/pos/admin/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('pos:adminSeo.dashboardTitle'),
      description: i18n.t('pos:adminSeo.dashboardDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosAdminDashboardPage,
})

function PosAdminDashboardPage() {
  const { t } = useTranslation('pos')

  return (
    <ScreenGuard screenKey="pos.admin.dashboard">
      <div className="mx-auto max-w-7xl space-y-6 p-6 print:max-w-none print:p-0 print:space-y-0">
        <div className="print:hidden">
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <LayoutDashboard className="h-6 w-6 text-primary" />
            {t('adminRoutes.dashboard.title')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {t('adminRoutes.dashboard.subtitle')}
          </p>
        </div>

        <PosDashboardPanel />
      </div>
    </ScreenGuard>
  )
}

