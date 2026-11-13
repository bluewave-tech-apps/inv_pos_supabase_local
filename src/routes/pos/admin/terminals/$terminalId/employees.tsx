import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization'
import { getAdminTerminalDetailServerFn } from '@/modules/pos/api/pos-terminals.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosEmployeeAssignmentPanel } from '@/modules/pos/components/admin/PosEmployeeAssignmentPanel'

export const Route = createFileRoute('/pos/admin/terminals/$terminalId/employees')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'Terminal Employee Assignments',
      description: 'Assign POS operators, configure time-bounded access, and manage operator PINs.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: TerminalEmployeesPage,
})

function TerminalEmployeesPage() {
  const { terminalId } = Route.useParams()
  const { hasPermission } = useAuthorization()

  const { data: terminal, isLoading } = useQuery({
    queryKey: ['pos-admin-terminal', terminalId],
    queryFn: () => getAdminTerminalDetailServerFn({ data: { terminalId } }),
  })

  return (
    <ScreenGuard screenKey="pos.admin.terminals.employees">
      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/pos/admin/terminals/$terminalId" params={{ terminalId }}>
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Terminal Detail
              </Link>
            </Button>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                <Users className="h-5 w-5 text-amber-400" />
                Terminal Operator Assignments
              </h1>
              <p className="text-sm text-muted-foreground">
                {terminal
                  ? `${terminal.terminalCode} — ${terminal.name} (${terminal.storeName ?? terminal.storeId})`
                  : 'Configure N:M terminal operator assignments and PIN credentials.'}
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/pos/admin/roles">View POS Role Matrix</Link>
          </Button>
        </div>

        {isLoading || !terminal ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            Loading terminal operator roster...
          </div>
        ) : (
          <PosEmployeeAssignmentPanel
            terminalId={terminal.id}
            terminalCode={terminal.terminalCode}
            terminalName={terminal.name}
            canManageAssignments={hasPermission('pos.employee.assign')}
            canResetPins={hasPermission('pos.pin.reset_others')}
            canUnlockPins={hasPermission('pos.pin.unlock')}
          />
        )}
      </div>
    </ScreenGuard>
  )
}
