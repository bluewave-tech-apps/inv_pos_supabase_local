import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, CreditCard } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import i18n from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosPaymentMethodsPanel } from '@/modules/pos/components/admin/PosPaymentMethodsPanel'

export const Route = createFileRoute('/pos/admin/payment-methods')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('pos:adminSeo.paymentMethodsTitle'),
      description: i18n.t('pos:adminSeo.paymentMethodsDescription'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosAdminPaymentMethodsPage,
})

function PosAdminPaymentMethodsPage() {
  const { t } = useTranslation('pos')

  return (
    <ScreenGuard screenKey="pos.admin.payment_methods">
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
                <CreditCard className="h-5 w-5 text-primary" />
                {t('adminRoutes.paymentMethods.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('adminRoutes.paymentMethods.subtitle')}
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/pos/admin/settings/general">
              {t('adminRoutes.paymentMethods.posSettings')}
            </Link>
          </Button>
        </div>

        <PosPaymentMethodsPanel />
      </div>
    </ScreenGuard>
  )
}

