import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ShoppingCart, PackageSearch } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import i18nInstance from '@/lib/i18n'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { ProductSearchPanel } from '@/modules/pos/components/ProductSearchPanel'
import { PosSessionLockOverlay } from '@/modules/pos/components/PosSessionLockOverlay'
import { usePosActiveTerminalSession } from '@/modules/pos/hooks/usePosActiveTerminalSession'
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store'

export const Route = createFileRoute('/pos/catalog')({
  head: () => ({
    meta: generateSeoMeta({
      title: i18nInstance.t('pos:opsSeo.catalogTitle'),
      description: i18nInstance.t('pos:opsSeo.catalogDesc'),
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosCatalogPage,
})

function PosCatalogPage() {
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

  return (
    <ScreenGuard screenKey="pos.ops.catalog">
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
                <PackageSearch className="h-5 w-5 text-primary" />
                {t('opsRoutes.catalog.title')}
              </h1>
              <p className="text-sm text-muted-foreground">
                {t('opsRoutes.catalog.subtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Badge variant="outline" className="py-1.5 px-3">
              {t('opsRoutes.catalog.cartBadge', {
                count: items.length,
                total: Number(totals.grandTotal).toFixed(2),
              })}
            </Badge>
            {hasOpenSession ? (
              <Button size="sm" asChild>
                <Link to="/pos/checkout">
                  <ShoppingCart className="h-4 w-4 me-1.5" />
                  {t('opsRoutes.nav.goToCheckout')}
                </Link>
              </Button>
            ) : (
              <Button size="sm" disabled>
                <ShoppingCart className="h-4 w-4 me-1.5" />
                {t('opsRoutes.nav.goToCheckout')}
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
          {!terminalId || !warehouseId ? (
            <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
              {t('opsRoutes.catalog.noTerminalHint')}
            </div>
          ) : (
            <ProductSearchPanel
              terminalId={terminalId}
              warehouseId={warehouseId}
              storeId={activeTerminal?.storeId}
              branchId={activeTerminal?.branchId}
            />
          )}
        </PosSessionLockOverlay>
      </div>
    </ScreenGuard>
  )
}

