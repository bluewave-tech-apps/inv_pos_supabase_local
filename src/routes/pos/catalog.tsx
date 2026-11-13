import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ShoppingCart, PackageSearch } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { ProductSearchPanel } from '@/modules/pos/components/ProductSearchPanel'
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store'
import { listPOSTerminalsServerFn } from '@/modules/pos/api/pos-checkout.api'

export const Route = createFileRoute('/pos/catalog')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Product Catalog',
      description: 'Search and add items from sellable POS terminal warehouses.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosCatalogPage,
})

function PosCatalogPage() {
  const { selectedTerminalId, selectedWarehouseId, items, getTotals } = usePOSCartStore()
  const { data: terminals = [] } = useQuery({
    queryKey: ['pos-terminals-catalog'],
    queryFn: () => listPOSTerminalsServerFn({ data: { onlyActive: true } }),
  })

  const activeTerminal =
    terminals.find((t) => t.id === selectedTerminalId) ?? terminals[0] ?? null
  const terminalId = selectedTerminalId || activeTerminal?.id || ''
  const warehouseId = selectedWarehouseId || activeTerminal?.defaultWarehouseId || ''
  const totals = getTotals()

  return (
    <ScreenGuard screenKey="pos.ops.catalog">
      <div className="mx-auto max-w-7xl space-y-6 p-6">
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
                <PackageSearch className="h-5 w-5 text-primary" />
                POS Sellable Catalog
              </h1>
              <p className="text-sm text-muted-foreground">
                Live warehouse stock availability (On Hand minus Reserved minus Safety Stock).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Badge variant="outline" className="py-1.5 px-3">
              {items.length} items · ${Number(totals.grandTotal).toFixed(2)}
            </Badge>
            <Button size="sm" asChild>
              <Link to="/pos/checkout">
                <ShoppingCart className="h-4 w-4 mr-1.5" />
                Go to Checkout
              </Link>
            </Button>
          </div>
        </div>

        {!terminalId || !warehouseId ? (
          <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
            Select or activate a POS terminal first to browse catalog items.
          </div>
        ) : (
          <ProductSearchPanel terminalId={terminalId} warehouseId={warehouseId} />
        )}
      </div>
    </ScreenGuard>
  )
}

