import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Cpu } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosDevicesManagementPanel } from '@/modules/pos/components/admin/PosDevicesManagementPanel'

export const Route = createFileRoute('/pos/admin/devices')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('pos:adminSeo.devicesTitle'),
      description: i18n.t('pos:adminSeo.devicesDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosAdminDevicesPage,
})

function PosAdminDevicesPage() {
  const { t } = useTranslation('pos')

  return (
    <ScreenGuard screenKey="pos.admin.devices">
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/admin/terminals">
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('adminRoutes.common.posAdmin')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <Cpu className="h-5 w-5 text-primary" />
                {t('adminRoutes.devices.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('adminRoutes.devices.subtitle')}
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/pos/admin/payment-methods">{t('adminRoutes.devices.paymentMethods')}</Link>
          </Button>
        </div>

        <PosDevicesManagementPanel />
      </div>
    </ScreenGuard>
  )
}

