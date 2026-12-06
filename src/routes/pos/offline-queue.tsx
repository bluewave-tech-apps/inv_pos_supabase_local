import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosOfflineQueuePanel } from '@/modules/pos/components/PosOfflineQueuePanel'

export const Route = createFileRoute('/pos/offline-queue')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.offlineQueueTitle'),
      description: i18nInstance.t('pos:opsSeo.offlineQueueDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosOfflineQueuePage,
})

function PosOfflineQueuePage() {
  const { t } = useTranslation('pos')
  return (
    <ScreenGuard screenKey="pos.ops.offline_queue">
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/checkout">
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('opsRoutes.nav.checkout')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <WifiOff className="h-5 w-5 text-primary" />
                {t('opsRoutes.offlineQueue.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('opsRoutes.offlineQueue.subtitle')}
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/pos/admin">{t('opsRoutes.nav.posDashboard')}</Link>
          </Button>
        </div>

        <PosOfflineQueuePanel />
      </div>
    </ScreenGuard>
  )
}

