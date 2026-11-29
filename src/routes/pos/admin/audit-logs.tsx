import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosAuditLogsViewer } from '@/modules/pos/components/admin/PosAuditLogsViewer'

export const Route = createFileRoute('/pos/admin/audit-logs')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Immutable Audit Logs',
      description: 'Inspect immutable POS administrative changes, PIN lockouts, approvals, overrides, and sync events.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosAdminAuditLogsPage,
})

function PosAdminAuditLogsPage() {
  return (
    <ScreenGuard screenKey="pos.admin.audit_logs">
      <div className="mx-auto max-w-7xl space-y-6 p-6 print:max-w-none print:p-0 print:space-y-0">
        <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/admin">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                POS Dashboard
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <ShieldAlert className="h-5 w-5 text-primary" />
                POS Security & Operational Audit Trail
              </h1>
              <p className="text-sm text-muted-foreground">
                Read-only database-enforced audit history accessible to authorized managers and POS auditors.
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/pos/admin/reports">Reports</Link>
          </Button>
        </div>

        <PosAuditLogsViewer />
      </div>
    </ScreenGuard>
  )
}

