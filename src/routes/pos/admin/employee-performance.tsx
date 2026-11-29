import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosEmployeePerformancePanel } from '@/modules/pos/components/admin/PosEmployeePerformancePanel'

export const Route = createFileRoute('/pos/admin/employee-performance')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Employee Shift & Sales Performance',
      description: 'Cashier sales totals, average ticket value, discounts granted, returns, voids, and drawer variances.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosEmployeePerformancePage,
})

function PosEmployeePerformancePage() {
  return (
    <ScreenGuard screenKey="pos.admin.employee_performance">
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
                <Users className="h-5 w-5 text-primary" />
                Employee Performance & Shift Metrics
              </h1>
              <p className="text-sm text-muted-foreground">
                Branch-scoped productivity, discounting behavior, voids, returns, and register count accuracy.
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/pos/admin/reports">Terminal Sales & Variance</Link>
          </Button>
        </div>

        <PosEmployeePerformancePanel />
      </div>
    </ScreenGuard>
  )
}

