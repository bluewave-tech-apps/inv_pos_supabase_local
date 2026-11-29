import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, BarChart3 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosReportsPanel } from '@/modules/pos/components/admin/PosReportsPanel'

export const Route = createFileRoute('/pos/admin/reports')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Financial & Cash Variance Reports',
      description: 'Branch-scoped POS terminal Z-reports, payment tender summaries, and cash discrepancy audits.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosAdminReportsPage,
})

function PosAdminReportsPage() {
  return (
    <ScreenGuard screenKey="pos.admin.reports">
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
                <BarChart3 className="h-5 w-5 text-primary" />
                POS Operational & Cash Variance Reports
              </h1>
              <p className="text-sm text-muted-foreground">
                Audit terminal daily totals, payment tenders, returns, and register cash over/short variance.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/pos/admin/employee-performance">Employee Performance</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/pos/admin/audit-logs">Audit Logs</Link>
            </Button>
          </div>
        </div>

        <PosReportsPanel />
      </div>
    </ScreenGuard>
  )
}

