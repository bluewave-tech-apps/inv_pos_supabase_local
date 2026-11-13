import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, CreditCard } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosPaymentMethodsPanel } from '@/modules/pos/components/admin/PosPaymentMethodsPanel'

export const Route = createFileRoute('/pos/admin/payment-methods')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Terminal Payment Methods',
      description: 'Configure accepted tender types, refund flags, reference rules, and amount caps per POS terminal.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosAdminPaymentMethodsPage,
})

function PosAdminPaymentMethodsPage() {
  return (
    <ScreenGuard screenKey="pos.admin.payment_methods">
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
                <CreditCard className="h-5 w-5 text-primary" />
                Terminal Payment Methods
              </h1>
              <p className="text-sm text-muted-foreground">
                Enable tenders, enforce authorization references, control refunds, and set tender limits.
              </p>
            </div>
          </div>
          <Button size="sm" variant="outline" asChild>
            <Link to="/pos/admin/settings/general">POS Settings</Link>
          </Button>
        </div>

        <PosPaymentMethodsPanel />
      </div>
    </ScreenGuard>
  )
}

