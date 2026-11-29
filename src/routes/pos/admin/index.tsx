import React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { LayoutDashboard } from 'lucide-react'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosDashboardPanel } from '@/modules/pos/components/admin/PosDashboardPanel'

export const Route = createFileRoute('/pos/admin/')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Control Center Dashboard',
      description: 'Real-time POS terminal health, active cash registers, payment mix, and alert telemetry.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosAdminDashboardPage,
})

function PosAdminDashboardPage() {
  return (
    <ScreenGuard screenKey="pos.admin.dashboard">
      <div className="mx-auto max-w-7xl space-y-6 p-6 print:max-w-none print:p-0 print:space-y-0">
        <div className="print:hidden">
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <LayoutDashboard className="h-6 w-6 text-primary" />
            POS Control Center
          </h1>
          <p className="text-sm text-muted-foreground">
            Enterprise multi-terminal operational health, tender share, and live shift cash variance tracking.
          </p>
        </div>

        <PosDashboardPanel />
      </div>
    </ScreenGuard>
  )
}

