import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Cpu } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosDevicesManagementPanel } from '@/modules/pos/components/admin/PosDevicesManagementPanel'

export const Route = createFileRoute('/pos/admin/devices')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Devices & Printers',
      description: 'Register POS hardware devices, monitor heartbeats, revoke compromised hardware, and configure thermal printers.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosAdminDevicesPage,
})

function PosAdminDevicesPage() {
  return (
    <ScreenGuard screenKey="pos.admin.devices">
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
                <Cpu className="h-5 w-5 text-primary" />
                POS Devices & Printers
              </h1>
              <p className="text-sm text-muted-foreground">
                Hardware registration, heartbeats, immediate device revocation, and default printer assignment.
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/pos/admin/payment-methods">Payment Methods</Link>
          </Button>
        </div>

        <PosDevicesManagementPanel />
      </div>
    </ScreenGuard>
  )
}

