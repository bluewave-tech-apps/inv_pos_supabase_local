import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, ShoppingBag } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosSettingsGroupPanel } from '@/modules/pos/components/admin/PosSettingsGroupPanel'

export const Route = createFileRoute('/pos/admin/settings/checkout')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Checkout, Payment & Offline Settings',
      description: 'Configure discount caps, price override rules, split tender limits, and offline sync thresholds.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosSettingsCheckoutPage,
})

function PosSettingsCheckoutPage() {
  return (
    <ScreenGuard screenKey="pos.admin.settings.checkout">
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
                <ShoppingBag className="h-5 w-5 text-primary" />
                POS Checkout, Payment & Offline Settings
              </h1>
              <p className="text-sm text-muted-foreground">
                Fine-tune cashier discount caps, split payments, gift card adapters, and offline queue boundaries.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" asChild>
              <Link to="/pos/admin/settings/general">General</Link>
            </Button>
            <Button size="sm" variant="default" asChild>
              <Link to="/pos/admin/settings/checkout">Checkout & Offline</Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link to="/pos/admin/settings/inventory">Inventory & Returns</Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link to="/pos/admin/settings/receipt">Receipts</Link>
            </Button>
          </div>
        </div>

        <PosSettingsGroupPanel
          groups={['CHECKOUT', 'PAYMENT', 'OFFLINE']}
          title="Checkout, Payment & Offline Policies"
          subtitle="Configure line discounts, suspended carts, tender rules, and resilient offline caps."
        />
      </div>
    </ScreenGuard>
  )
}

