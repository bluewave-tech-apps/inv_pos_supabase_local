import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Percent } from 'lucide-react'
import { Button } from '@/components/ui/button'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { CartLineEditor } from '@/modules/pos/components/CartLineEditor'
import { DiscountApprovalModal } from '@/modules/pos/components/DiscountApprovalModal'
import { usePOSCartStore, type POSCartItem } from '@/modules/pos/stores/pos-cart.store'

export const Route = createFileRoute('/pos/discounts')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.discountsTitle'),
      description: i18nInstance.t('pos:opsSeo.discountsDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosDiscountsPage,
})

function PosDiscountsPage() {
  const { t } = useTranslation('pos')
  const { selectedTerminalId, selectedWarehouseId, items } = usePOSCartStore()
  const [modalItem, setModalItem] = useState<POSCartItem | null>(null)
  const [modalMode, setModalMode] = useState<'MANUAL_DISCOUNT' | 'PRICE_OVERRIDE'>('MANUAL_DISCOUNT')

  return (
    <ScreenGuard screenKey="pos.ops.discounts">
      <div className="mx-auto max-w-5xl space-y-6 p-6">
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
                <Percent className="h-5 w-5 text-primary" />
                {t('opsRoutes.discounts.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('opsRoutes.discounts.subtitle')}
              </p>
            </div>
          </div>
          <Button size="sm" asChild>
            <Link to="/pos/checkout">{t('opsRoutes.nav.goToCheckout')}</Link>
          </Button>
        </div>

        <div className="space-y-3">
          {items.length === 0 ? (
            <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
              {t('opsRoutes.discounts.emptyCart')}
            </div>
          ) : (
            items.map((item) => (
              <CartLineEditor
                key={item.inventoryItemId}
                item={item}
                defaultWarehouseId={selectedWarehouseId || '1'}
                onRequestOverride={(it, mode) => {
                  setModalItem(it)
                  setModalMode(mode)
                }}
              />
            ))
          )}
        </div>

        <DiscountApprovalModal
          open={Boolean(modalItem)}
          onOpenChange={(v) => {
            if (!v) setModalItem(null)
          }}
          terminalId={selectedTerminalId || ''}
          item={modalItem}
          mode={modalMode}
        />
      </div>
    </ScreenGuard>
  )
}

