import React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PromotionSimulatorView } from '@/modules/promotions/components/PromotionSimulatorView'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'

export const Route = createFileRoute('/promotions/simulator')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('promotions:meta.simulatorTitle'),
      description: i18n.t('promotions:meta.simulatorDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PromotionSimulatorRoute,
})

function PromotionSimulatorRoute() {
  const { t } = useTranslation('promotions')
  return (
    <ScreenGuard screenKey="promotions.engine.simulator">
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('simulator.routeTitle')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('simulator.routeSubtitle')}
          </p>
        </div>
        <PromotionSimulatorView />
      </div>
    </ScreenGuard>
  )
}

