import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ScanBarcode, ShoppingCart } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { BarcodeScannerPanel } from '@/modules/pos/components/BarcodeScannerPanel'
import { CartLineEditor } from '@/modules/pos/components/CartLineEditor'
import { PosSessionLockOverlay } from '@/modules/pos/components/PosSessionLockOverlay'
import { usePosActiveTerminalSession } from '@/modules/pos/hooks/usePosActiveTerminalSession'
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store'

export const Route = createFileRoute('/pos/barcode')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.barcodeTitle'),
      description: i18nInstance.t('pos:opsSeo.barcodeDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosBarcodeScannerPage,
})

function PosBarcodeScannerPage() {
  const { t } = useTranslation('pos')
  const { items, getTotals } = usePOSCartStore()
  const {
    terminals,
    activeTerminal,
    activeTerminalId,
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
  const warehouseId = activeWarehouseId || ''
  const totals = getTotals()
  const formattedTotal = Number(totals.grandTotal).toFixed(2)

  return (
    <ScreenGuard screenKey="pos.ops.barcode">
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
                <ScanBarcode className="h-5 w-5 text-primary" />
                {t('opsRoutes.barcode.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('opsRoutes.barcode.subtitle')}
              </p>
            </div>
          </div>
          {hasOpenSession ? (
            <Button size="sm" asChild>
              <Link to="/pos/checkout">
                <ShoppingCart className="h-4 w-4 me-1.5" />
                {t('opsRoutes.barcode.checkoutWithTotal', { total: formattedTotal })}
              </Link>
            </Button>
          ) : (
            <Button size="sm" disabled>
              <ShoppingCart className="h-4 w-4 me-1.5" />
              {t('opsRoutes.barcode.checkoutWithTotal', { total: formattedTotal })}
            </Button>
          )}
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
          {!terminalId || !warehouseId ? (
            <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
              {t('opsRoutes.barcode.noActiveTerminal')}
            </div>
          ) : (
            <div className="space-y-6">
              <BarcodeScannerPanel terminalId={terminalId} warehouseId={warehouseId} />
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">
                    {t('opsRoutes.barcode.scannedCartLines', { count: items.length })}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {items.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {t('opsRoutes.barcode.emptyHint')}
                    </p>
                  ) : (
                    items.map((it) => (
                      <CartLineEditor
                        key={it.inventoryItemId}
                        item={it}
                        defaultWarehouseId={warehouseId}
                      />
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </PosSessionLockOverlay>
      </div>
    </ScreenGuard>
  )
}

