import React, { useState } from 'react'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, PauseCircle, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { suspendPOSCartServerFn } from '@/modules/pos/api/pos-checkout.api'
import { PosSessionLockOverlay } from '@/modules/pos/components/PosSessionLockOverlay'
import { usePosActiveTerminalSession } from '@/modules/pos/hooks/usePosActiveTerminalSession'
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store'

export const Route = createFileRoute('/pos/hold-cart')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.holdCartTitle'),
      description: i18nInstance.t('pos:opsSeo.holdCartDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosHoldCartPage,
})

function PosHoldCartPage() {
  const { t } = useTranslation('pos')
  const navigate = useNavigate()
  const {
    customerId,
    appliedCoupons,
    items,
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

  const [cartReference, setCartReference] = useState('')
  const [notes, setNotes] = useState('')

  const suspendMutation = useMutation({
    mutationFn: () => {
      if (!activeTerminalId || !activeSessionId || items.length === 0) {
        throw new Error(t('opsRoutes.holdCart.requirementsError'))
      }
      return suspendPOSCartServerFn({
        data: {
          posTerminalId: activeTerminalId,
          posSessionId: activeSessionId,
          customerId: customerId || null,
          cartReference: cartReference.trim() || undefined,
          couponCodes: appliedCoupons,
          notes: notes.trim() || null,
          lines: items.map((it) => ({
            inventoryItemId: it.inventoryItemId,
            warehouseId: it.warehouseId || activeWarehouseId || '1',
            unitOfMeasureId: it.unitOfMeasureId,
            quantity: it.quantity,
            manualUnitPrice: it.isManualPriceOverride ? it.unitPrice : null,
            manualDiscountAmount: it.discountAmount,
            notes: it.notes || null,
          })),
        },
      })
    },
    onSuccess: () => {
      clearCart()
      navigate({ to: '/pos/suspended-carts' })
    },
    onError: () => {
      void refetchTerminals()
    },
  })

  const totals = getTotals()

  return (
    <ScreenGuard screenKey="pos.ops.hold_cart">
      <div className="mx-auto max-w-3xl space-y-6 p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos">
                <ArrowLeft className="me-1.5 h-4 w-4 rtl:rotate-180" />
                {t('opsRoutes.nav.terminal')}
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <PauseCircle className="h-5 w-5 text-amber-500" />
                {t('opsRoutes.holdCart.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('opsRoutes.holdCart.subtitle')}
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/pos/suspended-carts">{t('opsRoutes.holdCart.viewHeldCarts')}</Link>
          </Button>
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
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {t('opsRoutes.holdCart.cartSummary', {
                  count: items.length,
                  total: Number(totals.grandTotal).toFixed(2),
                })}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>{t('opsRoutes.holdCart.referenceLabel')}</Label>
                <Input
                  value={cartReference}
                  onChange={(e) => setCartReference(e.target.value)}
                  placeholder={t('opsRoutes.holdCart.referencePlaceholder')}
                />
              </div>

              <div className="space-y-1.5">
                <Label>{t('opsRoutes.holdCart.notesLabel')}</Label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('opsRoutes.holdCart.notesPlaceholder')}
                />
              </div>

              {suspendMutation.error && (
                <p className="text-xs text-destructive">
                  {suspendMutation.error instanceof Error
                    ? suspendMutation.error.message
                    : t('opsRoutes.holdCart.failedSuspend')}
                </p>
              )}

              <Button
                disabled={!hasOpenSession || items.length === 0 || !activeTerminalId || suspendMutation.isPending}
                onClick={() => {
                  if (hasOpenSession) suspendMutation.mutate()
                }}
                className="w-full"
              >
                <CheckCircle2 className="h-4 w-4 me-2" />
                {suspendMutation.isPending
                  ? t('opsRoutes.holdCart.suspending')
                  : t('opsRoutes.holdCart.confirmButton')}
              </Button>
            </CardContent>
          </Card>
        </PosSessionLockOverlay>
      </div>
    </ScreenGuard>
  )
}

