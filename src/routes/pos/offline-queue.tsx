import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosOfflineQueuePanel } from '@/modules/pos/components/PosOfflineQueuePanel'

export const Route = createFileRoute('/pos/offline-queue')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Offline Sync Queue & Conflicts',
      description: 'Synchronize queued offline POS transactions idempotently and resolve inventory or staleness conflicts.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosOfflineQueuePage,
})

function PosOfflineQueuePage() {
  return (
    <ScreenGuard screenKey="pos.ops.offline_queue">
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/checkout">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Checkout
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <WifiOff className="h-5 w-5 text-primary" />
                POS Offline Sync Queue & Conflict Center
              </h1>
              <p className="text-sm text-muted-foreground">
                Idempotent synchronization engine with server-side cap validation and supervisor SoD resolution.
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/pos/admin">POS Dashboard</Link>
          </Button>
        </div>

        <PosOfflineQueuePanel />
      </div>
    </ScreenGuard>
  )
}

