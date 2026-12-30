import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Users, UserCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { CustomerSelectorDrawer } from '@/modules/pos/components/CustomerSelectorDrawer'
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store'

export const Route = createFileRoute('/pos/customers')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.customersTitle'),
      description: i18nInstance.t('pos:opsSeo.customersDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosCustomersPage,
})

function PosCustomersPage() {
  const { t } = useTranslation('pos')
  const [open, setOpen] = useState(true)
  const { customerId, customerName, customerDiscountPercent, availableStoreCredit } =
    usePOSCartStore()

  return (
    <ScreenGuard screenKey="pos.ops.customers">
      <div className="mx-auto max-w-4xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos">
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('opsRoutes.nav.terminal')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <Users className="h-5 w-5 text-primary" />
                {t('opsRoutes.customers.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('opsRoutes.customers.subtitle')}
              </p>
            </div>
          </div>
          <Button onClick={() => setOpen(true)}>{t('opsRoutes.customers.browseCreate')}</Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <UserCheck className="h-4 w-4" />
              {t('opsRoutes.customers.activeCartCustomer')}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-lg">
                {customerName || t('opsRoutes.checkout.walkInCustomer')}
              </p>
              <p className="text-xs text-muted-foreground">
                {customerId
                  ? t('opsRoutes.customers.customerIdLabel', { id: customerId })
                  : t('opsRoutes.customers.anonymousPricing')}
              </p>
            </div>
            <div className="flex gap-2">
              <Badge variant="secondary">
                {t('opsRoutes.customers.tierDiscount', { percent: customerDiscountPercent })}
              </Badge>
              <Badge variant="outline">
                {t('opsRoutes.customers.storeCredit', {
                  amount: Number(availableStoreCredit).toFixed(2),
                })}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <CustomerSelectorDrawer open={open} onOpenChange={setOpen} />
      </div>
    </ScreenGuard>
  )
}

