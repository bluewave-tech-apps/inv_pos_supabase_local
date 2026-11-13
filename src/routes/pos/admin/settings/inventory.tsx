import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Boxes } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosSettingsGroupPanel } from '@/modules/pos/components/admin/PosSettingsGroupPanel'

export const Route = createFileRoute('/pos/admin/settings/inventory')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Inventory & Return Settings',
      description: 'Configure return window days, quarantine warehouses, and stock check behavior across POS hierarchy.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosSettingsInventoryPage,
})

function PosSettingsInventoryPage() {
  return (
    <ScreenGuard screenKey="pos.admin.settings.inventory">
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/admin/terminals">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                POS Admin
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <Boxes className="h-5 w-5 text-primary" />
                POS Inventory & Return Settings
              </h1>
              <p className="text-sm text-muted-foreground">
                Control return eligibility windows, quarantine warehouse routing, and inventory stock visibility.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link to="/pos/admin/settings/general">General</Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link to="/pos/admin/settings/checkout">Checkout & Offline</Link>
            </Button>
            <Button size="sm" variant="default" asChild>
              <Link to="/pos/admin/settings/inventory">Inventory & Returns</Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link to="/pos/admin/settings/receipt">Receipts</Link>
            </Button>
          </div>
        </div>

        <PosSettingsGroupPanel
          groups={['INVENTORY']}
          title="Inventory & Return Rules"
          subtitle="Set standard return windows, quarantine destinations, and stock check enforcement."
        />
      </div>
    </ScreenGuard>
  )
}

