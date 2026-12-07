/**
 * POS Terminal Checkout Route (/pos/terminal/$terminalId)
 * Feature: 016-sales-management (T032)
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Monitor, ArrowLeft, CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import i18nInstance from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { executePOSCheckoutServerFn } from '@/modules/pos/api/pos-checkout.api';
import { PosSessionLockOverlay } from '@/modules/pos/components/PosSessionLockOverlay';
import { PosPromotionPanel } from '@/modules/pos/components/PosPromotionPanel';
import { usePosActiveTerminalSession } from '@/modules/pos/hooks/usePosActiveTerminalSession';
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store';
import {
  PosCheckoutModal,
  type PosCheckoutResultSummary,
} from '@/modules/pos/components/checkout/PosCheckoutModal';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';

export const Route = createFileRoute('/pos/terminal/$terminalId/')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.terminalCheckoutTitle'),
      description: i18nInstance.t('pos:opsSeo.terminalCheckoutDesc'),
    }),
  }),
  component: PosTerminalCheckoutPage,
});

function PosTerminalCheckoutPage() {
  const { t } = useTranslation('pos');
  const { terminalId } = Route.useParams();
  const cart = usePOSCartStore();
  const [completedResult, setCompletedResult] = useState<PosCheckoutResultSummary | null>(null);

  const {
    terminals,
    activeTerminal: terminal,
    activeSessionId,
    activeWarehouseId,
    isLoadingTerminals,
    hasOpenSession,
    isSessionBlocked,
    refetchTerminals,
    openSession,
    isOpeningSession,
    openSessionError,
    resetOpenSessionError,
  } = usePosActiveTerminalSession({ overrideTerminalId: terminalId });

  const checkoutMutation = useMutation({
    mutationFn: () => {
      if (!activeSessionId) {
        throw new Error(t('opsRoutes.terminalCheckout.sessionRequired'));
      }
      const warehouseFallback = activeWarehouseId || terminal?.defaultWarehouseId || '1';
      const totals = cart.getTotals();
      return executePOSCheckoutServerFn({
        data: {
          posTerminalId: terminalId,
          posSessionId: activeSessionId,
          customerId: cart.customerId || null,
          warehouseId: warehouseFallback,
          couponCodes: cart.appliedCoupons,
          promotionCodes: cart.appliedPromotionCodes,
          idempotencyKey: `POS-${terminalId}-${Date.now()}`,
          items: cart.items.map((item) => ({
            inventoryItemId: item.inventoryItemId,
            warehouseId: item.warehouseId || warehouseFallback,
            quantity: String(item.quantity),
            unitOfMeasureId: item.unitOfMeasureId,
            unitPrice: String(item.unitPrice),
            discountAmount: String(item.discountAmount ?? '0'),
            taxRatePercent: String(item.taxRatePercent ?? '0'),
            taxAmount: String(item.taxAmount ?? '0'),
          })),
          payments: [
            {
              paymentMethod: 'CASH',
              amount: totals.grandTotal,
            },
          ],
        } as any,
      });
    },
    onSuccess: (res: any) => {
      setCompletedResult(res);
      cart.clearCart();
    },
    onError: () => {
      void refetchTerminals();
    },
  });

  return (
    <ScreenGuard screenKey="pos.ops.terminal_checkout">
      <div className="p-6 max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos">
                <ArrowLeft className="w-4 h-4 me-1 rtl:rotate-180" />
                {t('opsRoutes.nav.posTerminals')}
              </Link>
            </Button>
            <div>
              <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
                <Monitor className="w-6 h-6 text-primary" />
                {terminal?.name || t('opsRoutes.terminalCheckout.terminalFallback', { id: terminalId })}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('opsRoutes.terminalCheckout.subtitle')}
              </p>
            </div>
          </div>
          <Badge variant="outline">{terminal?.code || terminalId}</Badge>
        </div>

        <PosSessionLockOverlay
          isLocked={isSessionBlocked}
          isLoading={isLoadingTerminals}
          terminal={terminal}
          terminals={terminals}
          onOpenSession={openSession}
          isOpeningSession={isOpeningSession}
          openSessionError={openSessionError}
          onResetOpenSessionError={resetOpenSessionError}
          onRefresh={() => {
            void refetchTerminals();
          }}
        >
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {t('opsRoutes.terminalCheckout.activeCart', { count: cart.items.length })}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {cart.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t('opsRoutes.terminalCheckout.emptyCart')}
                </p>
              ) : (
                <div className="space-y-2">
                  {cart.items.map((item, idx) => (
                    <div
                      key={`${item.inventoryItemId}-${idx}`}
                      className="flex items-center justify-between p-2 rounded border text-sm"
                    >
                      <div>
                        <div className="font-medium">{item.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {t('opsRoutes.terminalCheckout.qtyLine', {
                            qty: item.quantity,
                            price: item.unitPrice,
                          })}
                        </div>
                      </div>
                      <div className="font-mono font-medium">
                        {(Number(item.quantity) * Number(item.unitPrice)).toFixed(2)}
                      </div>
                    </div>
                  ))}
                  <PosPromotionPanel
                    allowDiscounts={terminal?.allowDiscounts !== false}
                    branchId={terminal?.branchId}
                    storeId={terminal?.storeId}
                  />
                  {(() => {
                    const totals = cart.getTotals();
                    return (
                      <div className="space-y-1 text-xs border-t pt-3">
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
                        <div className="flex justify-between font-bold text-sm pt-1 border-t">
                          <span>{t('cartOps.cart.grandTotal')}</span>
                          <span className="text-primary">{Number(totals.grandTotal).toFixed(2)}</span>
                        </div>
                      </div>
                    );
                  })()}
                  <div className="flex justify-end pt-2">
                    <Button
                      onClick={() => {
                        if (hasOpenSession) checkoutMutation.mutate();
                      }}
                      disabled={!hasOpenSession || checkoutMutation.isPending}
                    >
                      <CreditCard className="w-4 h-4 me-2" />
                      {t('opsRoutes.terminalCheckout.completeCheckout')}
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </PosSessionLockOverlay>

        <PosCheckoutModal
          open={Boolean(completedResult)}
          result={completedResult}
          onClose={() => setCompletedResult(null)}
          onPrintReceipt={() => window.print()}
        />
      </div>
    </ScreenGuard>
  );
}
