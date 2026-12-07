import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosPromotionPanel } from '@/modules/pos/components/PosPromotionPanel'
import { usePosActiveTerminalSession } from '@/modules/pos/hooks/usePosActiveTerminalSession'
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store'

export const Route = createFileRoute('/pos/promotions')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.promotionsTitle'),
      description: i18nInstance.t('pos:opsSeo.promotionsDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosPromotionsPage,
})

function PosPromotionsPage() {
  const { t } = useTranslation('pos')
  const { activeTerminal } = usePosActiveTerminalSession()
  const {
    items,
    appliedPromotions,
    appliedCoupons,
    promotionDiscountTotal,
    getTotals,
  } = usePOSCartStore()
  const totals = getTotals()

  return (
    <ScreenGuard screenKey="pos.ops.promotions">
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
                <Sparkles className="h-5 w-5 text-primary" />
                {t('opsRoutes.promotions.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('opsRoutes.promotions.summary', {
                  count: items.length,
                  savings: Number(promotionDiscountTotal).toFixed(2),
                })}
              </p>
            </div>
          </div>
          <Button size="sm" asChild>
            <Link to="/pos/checkout">{t('opsRoutes.promotions.returnToCheckout')}</Link>
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">{t('opsRoutes.promotions.redeemCouponTitle')}</CardTitle>
            </CardHeader>
            <CardContent>
              <PosPromotionPanel
                allowDiscounts={activeTerminal?.allowDiscounts !== false}
                branchId={activeTerminal?.branchId}
                storeId={activeTerminal?.storeId}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                {t('opsRoutes.promotions.activeSummaryTitle', {
                  promos: appliedPromotions.length,
                  coupons: appliedCoupons.length,
                })}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('cartOps.cart.subtotal')}</span>
                <span>{Number(totals.subtotal).toFixed(2)}</span>
              </div>
              {Number(totals.manualDiscountTotal) > 0 && (
                <div className="flex justify-between text-amber-600">
                  <span>{t('cartOps.cart.manualDiscounts')}</span>
                  <span>-{Number(totals.manualDiscountTotal).toFixed(2)}</span>
                </div>
              )}
              {Number(totals.promotionDiscountTotal) > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>{t('cartOps.cart.promoDiscounts')}</span>
                  <span>-{Number(totals.promotionDiscountTotal).toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted-foreground">{t('cartOps.cart.tax')}</span>
                <span>{Number(totals.taxTotal).toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm pt-2 border-t">
                <span>{t('cartOps.cart.grandTotal')}</span>
                <span className="text-primary">{Number(totals.grandTotal).toFixed(2)}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </ScreenGuard>
  )
}
