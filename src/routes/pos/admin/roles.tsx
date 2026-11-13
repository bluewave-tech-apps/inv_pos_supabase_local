import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Shield } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { generateSeoMeta } from '@/lib/seo/meta'
import { ScreenGuard } from '@/modules/rbac/components/PermissionGate'
import { getPosRolesMatrixServerFn } from '@/modules/pos/api/pos-employees.api'
import { PosRouteErrorFallback } from '@/modules/pos/components/PosErrorBoundary'
import { PosRoleMatrixView } from '@/modules/pos/components/admin/PosRoleMatrixView'

export const Route = createFileRoute('/pos/admin/roles')({
  head: () => ({
    meta: generateSeoMeta({
      title: 'POS Roles & Permission Matrix',
      description: 'Inspect the 7 POS role templates and their granular permission mappings.',
    }),
  }),
  errorComponent: ({ error, reset }) => (
    <PosRouteErrorFallback error={error as Error} reset={reset} />
  ),
  component: PosRolesAdminPage,
})

function PosRolesAdminPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['pos-roles-matrix'],
    queryFn: () => getPosRolesMatrixServerFn(),
  })

  return (
    <ScreenGuard screenKey="pos.admin.roles">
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
                <Shield className="h-5 w-5 text-amber-400" />
                POS Roles &amp; Permissions Matrix
              </h1>
              <p className="text-sm text-muted-foreground">
                Role-based permissions paired with branch, store, terminal, and warehouse ABAC rules.
              </p>
            </div>
          </div>
        </div>

        {isLoading || !data ? (
          <div className="rounded-lg border border-border p-10 text-center text-sm text-muted-foreground">
            Loading POS roles and permission catalog...
          </div>
        ) : (
          <PosRoleMatrixView roles={data.roles} permissions={data.permissions} />
        )}
      </div>
    </ScreenGuard>
  )
}

