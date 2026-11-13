import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Vault } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { listCashRegistersServerFn } from '@/modules/pos/api/pos-registers.api'
import {
  getTerminalAdminLookupsServerFn,
  listAdminTerminalsServerFn,
} from '@/modules/pos/api/pos-terminals.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { CashRegisterTable } from '@/modules/pos/components/admin/CashRegisterTable'

export const Route = createFileRoute('/pos/admin/registers')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Cash Register Management',
      description: 'Configure store cash registers and flexible terminal-register pairings.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: CashRegistersAdminPage,
})

function CashRegistersAdminPage() {
  const { hasPermission } = useAuthorization()

  const { data: registers = [], isLoading } = useQuery({
    queryKey: ['pos-cash-registers'],
    queryFn: () => listCashRegistersServerFn({ data: {} }),
  })

  const { data: lookups } = useQuery({
    queryKey: ['pos-terminal-admin-lookups'],
    queryFn: () => getTerminalAdminLookupsServerFn(),
  })

  const { data: terminalsPage } = useQuery({
    queryKey: ['pos-admin-terminals-for-pair'],
    queryFn: () => listAdminTerminalsServerFn({ data: { page: 1, pageSize: 100 } }),
  })

  return (
    <ScreenGuard screenKey="pos.admin.registers">
      <div className="mx-auto max-w-7xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/admin/terminals">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                POS Terminals
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <Vault className="h-5 w-5 text-amber-400" />
                Cash Register Management
              </h1>
              <p className="text-sm text-muted-foreground">
                Create store-level cash drawers and flexibly pair them to one or more POS terminals.
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/pos/admin/register-sessions">Register Sessions History</Link>
          </Button>
        </div>

        {isLoading || !lookups ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            Loading cash registers and store directory...
          </div>
        ) : (
          <CashRegisterTable
            registers={registers}
            stores={lookups.stores}
            currencies={lookups.currencies}
            terminals={terminalsPage?.items ?? []}
            canCreate={hasPermission('pos.register.create')}
            canUpdate={hasPermission('pos.register.update')}
            canPair={hasPermission('pos.register.pair')}
          />
        )}
      </div>
    </ScreenGuard>
  )
}

