import React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PromotionSimulatorView } from '@/modules/promotions/components/PromotionSimulatorView'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'

export const Route = createFileRoute('/promotions/simulator')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Promotion Simulator',
      description: 'Test promotion stacking, conditions, coupons, and free gifts with zero side-effects.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PromotionSimulatorRoute,
})

function PromotionSimulatorRoute() {
  return (
    <ScreenGuard screenKey="promotions.engine.simulator">
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Promotion Rule Simulator</h1>
          <p className="text-sm text-muted-foreground">
            Dry-run any cart combination across POS, Online, Mobile, or B2B without mutating stock or coupon usage.
          </p>
        </div>
        <PromotionSimulatorView />
      </div>
    </ScreenGuard>
  )
}

