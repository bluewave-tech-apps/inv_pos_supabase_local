/**
 * POS Terminal Checkout Route (/pos/terminal/$terminalId)
 * Feature: 016-sales-management (T032)
 */

import React, { useEffect, useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Monitor, ArrowLeft, CreditCard, AlertTriangle, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import i18nInstance from '@/lib/i18n';
import { generateSeoMeta } from '@/lib/seo/meta';
import { executePOSCheckoutServerFn } from '@/modules/pos/api/pos-checkout.api';
import { PosSessionLockOverlay } from '@/modules/pos/components/PosSessionLockOverlay';
import { PosPromotionPanel } from '@/modules/pos/components/PosPromotionPanel';
import { usePosActiveTerminalSession } from '@/modules/pos/hooks/usePosActiveTerminalSession';
import { usePosChannelPaymentMethods } from '@/modules/pos/hooks/usePosChannelPaymentMethods';
import { getLocalizedPaymentMethodLabel } from '@/modules/pos/utils/pos-payment-methods';
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store';
import {
  PosCheckoutModal,
  type PosCheckoutResultSummary,
} from '@/modules/pos/components/checkout/PosCheckoutModal';
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';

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
  const { t, i18n } = useTranslation('pos');
  const { hasPermission } = useAuthorization();
  const { terminalId } = Route.useParams();
  const cart = usePOSCartStore();
  const [completedResult, setCompletedResult] = useState<PosCheckoutResultSummary | null>(null);
  const [selectedMethodKey, setSelectedMethodKey] = useState<string>('');
  const [paymentReference, setPaymentReference] = useState<string>('');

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

  const channelPayments = usePosChannelPaymentMethods(terminalId);
  const canManageChannelPayments =
    hasPermission('sales_channels.payments.manage') ||
    hasPermission('sales_channels.payments.view');
  const availableMethods = channelPayments.methods.filter((m) =>
    m.legacyEnumValue === 'STORE_CREDIT' ? Boolean(cart.customerId) : true
  );
  const noActiveChannelMethods =
    channelPayments.channelHasConfiguredMethods &&
    availableMethods.length === 0 &&
    !channelPayments.isLoading;

  useEffect(() => {
    if (availableMethods.length === 0) {
      setSelectedMethodKey('');
      return;
    }
    if (!availableMethods.some((m) => m.key === selectedMethodKey)) {
      setSelectedMethodKey(availableMethods[0].key);
    }
  }, [availableMethods, selectedMethodKey]);

  const selectedMethod =
    availableMethods.find((m) => m.key === selectedMethodKey) ?? availableMethods[0] ?? null;

  const missingRequiredRef = Boolean(
    selectedMethod &&
      (selectedMethod.requiresReference || selectedMethod.legacyEnumValue === 'GIFT_CARD') &&
      !paymentReference.trim()
  );

  const checkoutMutation = useMutation({
    mutationFn: () => {
      if (!activeSessionId) {
        throw new Error(t('opsRoutes.terminalCheckout.sessionRequired'));
      }
      if (!selectedMethod) {
        throw new Error(t('cartOps.paymentModal.noActiveChannelMethodsTitle'));
      }
      const warehouseFallback = activeWarehouseId || terminal?.defaultWarehouseId || '1';
      const totals = cart.getTotals();
      return executePOSCheckoutServerFn({
        data: {
          posTerminalId: terminalId,
          posSessionId: activeSessionId,
          salesChannelId:
            channelPayments.salesChannelId ?? terminal?.salesChannelId ?? null,
          customerId: cart.customerId || null,
          warehouseId: warehouseFallback,
          couponCodes: cart.appliedCoupons,
          promotionCodes: cart.appliedPromotionCodes,
          idempotencyKey: `POS-${terminalId}-${crypto.randomUUID()}`,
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
              paymentMethod: selectedMethod.legacyEnumValue,
              paymentMethodCode: selectedMethod.code,
              paymentMethodId: selectedMethod.paymentMethodId,
              salesChannelPaymentMethodId: selectedMethod.salesChannelPaymentMethodId,
              paymentReference: paymentReference.trim() || null,
              amount: totals.grandTotal,
            },
          ],
        } as any,
      });
    },
    onSuccess: (res: any) => {
      setCompletedResult(res);
      setPaymentReference('');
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
                  {noActiveChannelMethods && (
                    <div
                      role="alert"
                      className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive space-y-2"
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <div className="font-semibold">
                            {t('cartOps.paymentModal.noActiveChannelMethodsTitle')}
                          </div>
                          <div>
                            {t('cartOps.paymentModal.noActiveChannelMethodsDesc', {
                              channel:
                                channelPayments.salesChannelName ||
                                channelPayments.salesChannelId ||
                                '',
                            })}
                          </div>
                        </div>
                      </div>
                      {canManageChannelPayments && channelPayments.salesChannelId && (
                        <Button asChild variant="outline" size="sm" className="h-7 text-xs">
                          <Link
                            to="/sales-channels/$channelId/payments"
                            params={{ channelId: channelPayments.salesChannelId }}
                          >
                            <Settings2 className="w-3.5 h-3.5 me-1.5" />
                            {t('cartOps.paymentModal.configureChannelPayments')}
                          </Link>
                        </Button>
                      )}
                    </div>
                  )}
                  {!noActiveChannelMethods && availableMethods.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">
                          {t('opsRoutes.terminalCheckout.paymentMethodLabel')}
                        </Label>
                        <Select
                          value={selectedMethod?.key ?? ''}
                          onValueChange={setSelectedMethodKey}
                        >
                          <SelectTrigger className="h-9 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {availableMethods.map((m) => (
                              <SelectItem key={m.key} value={m.key} className="text-xs">
                                {m.source === 'SALES_CHANNEL'
                                  ? getLocalizedPaymentMethodLabel(m, i18n.language)
                                  : t(`cartOps.paymentModal.methods.${m.legacyEnumValue}`, {
                                      defaultValue: m.name,
                                    })}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">
                          {selectedMethod?.requiresReference ||
                          selectedMethod?.legacyEnumValue === 'GIFT_CARD'
                            ? t('cartOps.paymentModal.authRequiredLabel')
                            : t('cartOps.paymentModal.refLabel')}
                        </Label>
                        <Input
                          className="h-9 text-xs"
                          value={paymentReference}
                          onChange={(e) => setPaymentReference(e.target.value)}
                          placeholder={t('cartOps.paymentModal.refPlaceholder')}
                        />
                      </div>
                    </div>
                  )}
                  <div className="flex justify-end pt-2">
                    <Button
                      onClick={() => {
                        if (hasOpenSession) checkoutMutation.mutate();
                      }}
                      disabled={
                        !hasOpenSession ||
                        checkoutMutation.isPending ||
                        channelPayments.isLoading ||
                        noActiveChannelMethods ||
                        !selectedMethod ||
                        missingRequiredRef
                      }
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
