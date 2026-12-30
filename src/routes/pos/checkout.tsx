import React, { useEffect, useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, CreditCard, PauseCircle, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { CartLineEditor } from '@/modules/pos/components/CartLineEditor'
import { CustomerSelectorDrawer } from '@/modules/pos/components/CustomerSelectorDrawer'
import { DiscountApprovalModal } from '@/modules/pos/components/DiscountApprovalModal'
import { PosSessionLockOverlay } from '@/modules/pos/components/PosSessionLockOverlay'
import { PosPromotionPanel } from '@/modules/pos/components/PosPromotionPanel'
import {
  SplitPaymentWorkbench,
  type SplitPaymentRow,
} from '@/modules/pos/components/SplitPaymentWorkbench'
import { executePOSCheckoutServerFn } from '@/modules/pos/api/pos-checkout.api'
import { getAdminTerminalDetailServerFn } from '@/modules/pos/api/pos-terminals.api'
import { usePosActiveTerminalSession } from '@/modules/pos/hooks/usePosActiveTerminalSession'
import { usePosChannelPaymentMethods } from '@/modules/pos/hooks/usePosChannelPaymentMethods'
import { usePOSCartStore, type POSCartItem } from '@/modules/pos/stores/pos-cart.store'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'

export const Route = createFileRoute('/pos/checkout')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.checkoutTitle'),
      description: i18nInstance.t('pos:opsSeo.checkoutDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosCheckoutWorkbenchPage,
})

function PosCheckoutWorkbenchPage() {
  const { t, i18n } = useTranslation('pos')
  const { hasPermission } = useAuthorization()
  const navigate = useNavigate()
  const [customerOpen, setCustomerOpen] = useState(false)
  const [allowPartial, setAllowPartial] = useState(false)
  const [overrideTarget, setOverrideTarget] = useState<{
    item: POSCartItem
    mode: 'MANUAL_DISCOUNT' | 'PRICE_OVERRIDE'
  } | null>(null)

  const {
    selectedRegisterSessionId,
    selectedEmployeeShiftId,
    resumedFromSuspendedCartId,
    customerId,
    customerName,
    availableStoreCredit,
    items,
    appliedCoupons,
    appliedPromotionCodes,
    overrideReason,
    approvedByEmployeeId,
    overrideApprovalId,
    clearCart,
    getTotals,
  } = usePOSCartStore()

  const {
    terminals,
    activeTerminal,
    activeTerminalId,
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
  } = usePosActiveTerminalSession()

  const terminalId = activeTerminalId || ''
  const sessionId = activeSessionId || ''
  const defaultWarehouseId = activeWarehouseId || ''

  useEffect(() => {
    if (!hasOpenSession) {
      setCustomerOpen(false)
      setOverrideTarget(null)
    }
  }, [hasOpenSession])

  const { data: terminalDetail } = useQuery({
    queryKey: ['pos-terminal-detail-checkout', terminalId],
    enabled: Boolean(terminalId),
    queryFn: () => getAdminTerminalDetailServerFn({ data: { terminalId } }),
  })

  const channelPayments = usePosChannelPaymentMethods(terminalId)
  const canManageChannelPayments =
    hasPermission('sales_channels.payments.manage') ||
    hasPermission('sales_channels.payments.view')
  const activeChannelName = i18n.language.toLowerCase().startsWith('ar')
    ? channelPayments.salesChannelNameAr ||
      channelPayments.salesChannelName ||
      channelPayments.salesChannelCode
    : channelPayments.salesChannelName ||
      channelPayments.salesChannelNameAr ||
      channelPayments.salesChannelCode

  const totals = getTotals()

  const checkoutMutation = useMutation({
    mutationFn: (payments: SplitPaymentRow[]) => {
      if (!terminalId || !sessionId) {
        throw new Error(t('opsRoutes.checkout.sessionRequiredError'))
      }
      return executePOSCheckoutServerFn({
        data: {
          posTerminalId: terminalId,
          posSessionId: sessionId,
          registerSessionId: selectedRegisterSessionId || null,
          employeeShiftId: selectedEmployeeShiftId || null,
          warehouseId: defaultWarehouseId || null,
          customerId: customerId || null,
          exchangeRate: '1.000000',
          allowPartialPayment: allowPartial,
          salesChannelId:
            channelPayments.salesChannelId ?? activeTerminal?.salesChannelId ?? null,
          overrideReason: overrideReason || null,
          approvedByEmployeeId: approvedByEmployeeId || null,
          approvalId: overrideApprovalId || null,
          couponCodes: appliedCoupons,
          promotionCodes: appliedPromotionCodes,
          resumedFromSuspendedCartId: resumedFromSuspendedCartId || null,
          idempotencyKey: `POS-${terminalId}-${crypto.randomUUID()}`,
          items: items.map((it) => ({
            inventoryItemId: it.inventoryItemId,
            warehouseId: it.warehouseId || defaultWarehouseId || null,
            quantity: it.quantity,
            unitOfMeasureId: it.unitOfMeasureId,
            unitPrice: it.unitPrice,
            discountAmount: it.discountAmount,
            taxRatePercent: it.taxRatePercent,
            taxAmount: it.taxAmount,
            isManualPriceOverride: it.isManualPriceOverride,
            manualPriceReason: it.manualPriceReason ?? null,
            approvedByUserId: it.approvedByUserId ?? null,
            approvalId: it.approvalId ?? null,
            notes: it.notes ?? null,
          })),
          payments: payments.map((p) => ({
            paymentMethod: p.paymentMethod,
            paymentMethodCode: p.paymentMethodCode ?? null,
            paymentMethodId: p.paymentMethodId ?? null,
            salesChannelPaymentMethodId: p.salesChannelPaymentMethodId ?? null,
            amount: Number(p.amount).toFixed(4),
            paymentReference: p.paymentReference?.trim() || null,
          })),
        },
      })
    },
    onSuccess: (res) => {
      clearCart()
      navigate({
        to: '/pos/receipt/$invoiceId',
        params: { invoiceId: res.invoiceId },
      })
    },
    onError: () => {
      void refetchTerminals()
    },
  })

  const warehouseOptions =
    (terminalDetail?.warehouses ?? []).map((w) => ({
      warehouseId: w.warehouseId,
      warehouseName: w.warehouseName ?? t('opsRoutes.checkout.warehouseFallback', { id: w.warehouseId }),
      warehouseCode: w.warehouseCode ?? undefined,
    }))

  return (
    <ScreenGuard screenKey="pos.ops.checkout">
      <div className="mx-auto max-w-7xl space-y-6 p-6">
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
                <CreditCard className="h-5 w-5 text-primary" />
                {t('opsRoutes.checkout.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('opsRoutes.checkout.terminalPrefix', {
                  terminal: activeTerminal?.code || terminalId || t('opsRoutes.checkout.unselected'),
                })}{' '}
                ·{' '}
                {sessionId
                  ? t('opsRoutes.checkout.sessionId', { id: sessionId })
                  : t('opsRoutes.checkout.noOpenSession')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!hasOpenSession}
              onClick={() => {
                if (hasOpenSession) setCustomerOpen(true)
              }}
            >
              <Users className="h-4 w-4 me-1.5" />
              {customerName || t('opsRoutes.checkout.walkInCustomer')}
            </Button>
            {hasOpenSession ? (
              <Button variant="outline" size="sm" asChild>
                <Link to="/pos/hold-cart">
                  <PauseCircle className="h-4 w-4 me-1.5" />
                  {t('opsRoutes.checkout.holdCart')}
                </Link>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>
                <PauseCircle className="h-4 w-4 me-1.5" />
                {t('opsRoutes.checkout.holdCart')}
              </Button>
            )}
          </div>
        </div>

        <PosSessionLockOverlay
          isLocked={isSessionBlocked}
          isLoading={isLoadingTerminals}
          terminal={activeTerminal}
          terminals={terminals}
          onOpenSession={openSession}
          isOpeningSession={isOpeningSession}
          openSessionError={openSessionError}
          onResetOpenSessionError={resetOpenSessionError}
          onRefresh={() => {
            void refetchTerminals()
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('opsRoutes.checkout.cartLines', { count: items.length })}
                </h2>
                {resumedFromSuspendedCartId && (
                  <Badge variant="secondary">{t('opsRoutes.checkout.resumedHeldCart')}</Badge>
                )}
              </div>

              {items.length === 0 ? (
                <div className="rounded-lg border border-dashed p-10 text-center space-y-3">
                  <p className="text-sm text-muted-foreground">
                    {t('opsRoutes.checkout.emptyCart')}
                  </p>
                  <div className="flex justify-center gap-2">
                    <Button size="sm" variant="outline" asChild>
                      <Link to="/pos/catalog">{t('opsRoutes.checkout.browseCatalog')}</Link>
                    </Button>
                    <Button size="sm" variant="outline" asChild>
                      <Link to="/pos/barcode">{t('opsRoutes.checkout.openScanner')}</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                items.map((item) => (
                  <CartLineEditor
                    key={item.inventoryItemId}
                    item={item}
                    defaultWarehouseId={defaultWarehouseId}
                    warehouses={warehouseOptions}
                    allowDiscounts={terminalDetail?.allowDiscounts !== false}
                    onRequestOverride={(it, mode) => {
                      if (hasOpenSession) setOverrideTarget({ item: it, mode })
                    }}
                  />
                ))
              )}
            </div>

            <div className="lg:col-span-5">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {t('opsRoutes.checkout.paymentAndSettlement')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <PosPromotionPanel
                    allowDiscounts={terminalDetail?.allowDiscounts !== false}
                    branchId={activeTerminal?.branchId}
                    storeId={activeTerminal?.storeId}
                  />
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
                  <SplitPaymentWorkbench
                    grandTotal={totals.grandTotal}
                    customerId={customerId}
                    availableStoreCredit={availableStoreCredit}
                    allowPartialPayment={allowPartial}
                    onAllowPartialChange={setAllowPartial}
                    isSubmitting={checkoutMutation.isPending}
                    currencySymbol={activeTerminal?.defaultCurrencySymbol || '$'}
                    paymentMethods={channelPayments.methods}
                    channelHasConfiguredMethods={channelPayments.channelHasConfiguredMethods}
                    salesChannelId={
                      channelPayments.salesChannelId ?? activeTerminal?.salesChannelId ?? null
                    }
                    salesChannelName={activeChannelName}
                    canManageChannelPayments={canManageChannelPayments}
                    isLoadingPaymentMethods={channelPayments.isLoading}
                    errorMessage={
                      checkoutMutation.error
                        ? checkoutMutation.error instanceof Error
                          ? checkoutMutation.error.message
                          : t('opsRoutes.common.unexpectedError')
                        : null
                    }
                    onConfirmCheckout={(payments) => {
                      if (hasOpenSession) checkoutMutation.mutate(payments)
                    }}
                  />
                </CardContent>
              </Card>
            </div>
          </div>
        </PosSessionLockOverlay>

        <CustomerSelectorDrawer open={customerOpen} onOpenChange={setCustomerOpen} />

        <DiscountApprovalModal
          open={Boolean(overrideTarget)}
          onOpenChange={(v) => {
            if (!v) setOverrideTarget(null)
          }}
          terminalId={terminalId}
          item={overrideTarget?.item ?? null}
          mode={overrideTarget?.mode ?? 'MANUAL_DISCOUNT'}
        />
      </div>
    </ScreenGuard>
  )
}
