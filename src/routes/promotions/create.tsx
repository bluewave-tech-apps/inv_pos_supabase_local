import React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PromotionWizard } from '@/modules/promotions/components/PromotionWizard'
import { PromotionRouteErrorFallback } from '@/modules/promotions/components/PromotionErrorBoundary'

export const Route = createFileRoute('/promotions/create')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('promotions:meta.createTitle'),
      description: i18n.t('promotions:meta.createDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PromotionRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: CreatePromotionRoute,
})

function CreatePromotionRoute() {
  return (
    <ScreenGuard screenKey="promotions.catalog.create">
      <div className="p-6">
        <PromotionWizard />
      </div>
    </ScreenGuard>
  )
}

