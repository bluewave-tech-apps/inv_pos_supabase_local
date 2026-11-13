import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosSettingsGroupPanel } from '@/modules/pos/components/admin/PosSettingsGroupPanel'

export const Route = createFileRoute('/pos/admin/settings/general')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS General & Register Settings',
      description: 'Configure POS General, PIN security, refund ceilings, and Cash Register variance policies.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosSettingsGeneralPage,
})

function PosSettingsGeneralPage() {
  return (
    <ScreenGuard screenKey="pos.admin.settings.general">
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
                <Settings className="h-5 w-5 text-primary" />
                POS General & Register Settings
              </h1>
              <p className="text-sm text-muted-foreground">
                Company, branch, store, and terminal defaults for security, PIN lockouts, and cash drawers.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="default" asChild>
              <Link to="/pos/admin/settings/general">General</Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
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
          groups={['GENERAL', 'REGISTER']}
          title="General & Register Configuration"
          subtitle="Manage currency defaults, customer enforcement, PIN lockouts, refund caps, and drawer reconciliation tolerances."
        />
      </div>
    </ScreenGuard>
  )
}

