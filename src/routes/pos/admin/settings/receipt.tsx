import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Printer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosSettingsGroupPanel } from '@/modules/pos/components/admin/PosSettingsGroupPanel'

export const Route = createFileRoute('/pos/admin/settings/receipt')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('pos:adminSeo.settingsReceiptTitle'),
      description: i18n.t('pos:adminSeo.settingsReceiptDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosSettingsReceiptPage,
})

function PosSettingsReceiptPage() {
  const { t } = useTranslation('pos')

  return (
    <ScreenGuard screenKey="pos.admin.settings.receipt">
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
                <Printer className="h-5 w-5 text-primary" />
                {t('adminRoutes.settings.receiptTitle')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('adminRoutes.settings.receiptSubtitle')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link to="/pos/admin/settings/general">{t('adminRoutes.settings.tabGeneral')}</Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link to="/pos/admin/settings/checkout">{t('adminRoutes.settings.tabCheckout')}</Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link to="/pos/admin/settings/inventory">
                {t('adminRoutes.settings.tabInventory')}
              </Link>
            </Button>
            <Button size="sm" variant="default" asChild>
              <Link to="/pos/admin/settings/receipt">{t('adminRoutes.settings.tabReceipt')}</Link>
            </Button>
          </div>
        </div>

        <PosSettingsGroupPanel
          groups={['RECEIPT']}
          title={t('adminRoutes.settings.receiptPanelTitle')}
          subtitle={t('adminRoutes.settings.receiptPanelSubtitle')}
          showReceiptPreview
        />
      </div>
    </ScreenGuard>
  )
}

