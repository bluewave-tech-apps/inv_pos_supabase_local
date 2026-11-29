import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, ScanBarcode, ShoppingCart } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
      title: 'POS Barcode Scanner',
      description: 'High-speed barcode and SKU scanner into active POS cart.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosBarcodeScannerPage,
})

function PosBarcodeScannerPage() {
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

  return (
    <ScreenGuard screenKey="pos.ops.barcode">
      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Terminal
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <ScanBarcode className="h-5 w-5 text-primary" />
                Barcode Scanner
              </h1>
              <p className="text-sm text-muted-foreground">
                Rapid barcode & SKU entry synchronized to live price lists.
              </p>
            </div>
          </div>
          {hasOpenSession ? (
            <Button size="sm" asChild>
              <Link to="/pos/checkout">
                <ShoppingCart className="h-4 w-4 mr-1.5" />
                Checkout (${Number(totals.grandTotal).toFixed(2)})
              </Link>
            </Button>
          ) : (
            <Button size="sm" disabled>
              <ShoppingCart className="h-4 w-4 mr-1.5" />
              Checkout (${Number(totals.grandTotal).toFixed(2)})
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
              No active POS terminal / warehouse selected.
            </div>
          ) : (
            <div className="space-y-6">
              <BarcodeScannerPanel terminalId={terminalId} warehouseId={warehouseId} />
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Scanned Cart Lines ({items.length})</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {items.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Scan your first item above.</p>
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

