import React, { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft, Users, UserCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { CustomerSelectorDrawer } from '@/modules/pos/components/CustomerSelectorDrawer'
import { usePOSCartStore } from '@/modules/pos/stores/pos-cart.store'

export const Route = createFileRoute('/pos/customers')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Customer Selection',
      description: 'Attach or quick-create a customer account on the active POS cart.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosCustomersPage,
})

function PosCustomersPage() {
  const [open, setOpen] = useState(true)
  const { customerId, customerName, customerDiscountPercent, availableStoreCredit } =
    usePOSCartStore()

  return (
    <ScreenGuard screenKey="pos.ops.customers">
      <div className="mx-auto max-w-4xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Terminal
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <Users className="h-5 w-5 text-primary" />
                Customer Selection
              </h1>
              <p className="text-sm text-muted-foreground">
                Manage customer attachment, tier discounts, and store credit eligibility.
              </p>
            </div>
          </div>
          <Button onClick={() => setOpen(true)}>Browse / Create Customer</Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <UserCheck className="h-4 w-4" />
              Current Active Cart Customer
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-lg">{customerName || 'Walk-in Customer'}</p>
              <p className="text-xs text-muted-foreground">
                {customerId ? `Customer ID #${customerId}` : 'Standard anonymous walk-in pricing'}
              </p>
            </div>
            <div className="flex gap-2">
              <Badge variant="secondary">Tier Discount: {customerDiscountPercent}%</Badge>
              <Badge variant="outline">
                Store Credit: ${Number(availableStoreCredit).toFixed(2)}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <CustomerSelectorDrawer open={open} onOpenChange={setOpen} />
      </div>
    </ScreenGuard>
  )
}

