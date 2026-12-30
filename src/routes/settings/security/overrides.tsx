import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ShieldAlert, ArrowLeft } from 'lucide-react'
import {
  getOverridesServerFn,
  createPermissionOverrideServerFn,
  revokePermissionOverrideServerFn,
} from '@/modules/rbac/api/overrides.server'
import { getPermissionsCatalogServerFn } from '@/modules/rbac/api/permissions.server'
import { getEmployeesServerFn } from '@/modules/employees/api/employees.server'
import { getScopeTargetsServerFn } from '@/modules/rbac/api/assignments.server'
import { PermissionOverridesTable } from '@/modules/rbac/components/PermissionOverridesTable'
import { PermissionOverrideDialog } from '@/modules/rbac/components/PermissionOverrideDialog'
import type { CreatePermissionOverrideInput } from '@/modules/rbac/schemas/override.schema'

export const Route = createFileRoute('/settings/security/overrides')({
  component: UserOverridesPage,
})

function UserOverridesPage() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()

  // 1. Fetch overrides
  const { data: overridesData, isLoading: isLoadingOverrides } = useQuery({
    queryKey: ['security', 'overrides'],
    queryFn: () => getOverridesServerFn({ data: {} }),
  })

  // 2. Fetch permissions catalog
  const { data: permissions = [] } = useQuery({
    queryKey: ['security', 'permissions'],
    queryFn: () => getPermissionsCatalogServerFn({ data: {} }),
  })

  // 3. Fetch employees list
  const { data: employeesData } = useQuery({
    queryKey: ['employees', 'list'],
    queryFn: () => getEmployeesServerFn({ data: { limit: 100 } }),
  })

  // 4. Fetch scope targets
  const { data: targetsData } = useQuery({
    queryKey: ['security', 'scope-targets'],
    queryFn: () => getScopeTargetsServerFn(),
  })

  // Revoke mutation
  const revokeMutation = useMutation({
    mutationFn: (data: { overrideId: string; revocationReason: string }) =>
      revokePermissionOverrideServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['security', 'overrides'] })
    },
  })

  // Create mutation
  const createMutation = useMutation({
    mutationFn: (data: CreatePermissionOverrideInput) =>
      createPermissionOverrideServerFn({ data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['security', 'overrides'] })
    },
  })

  const handleRevoke = async (overrideId: string, reason: string) => {
    await revokeMutation.mutateAsync({
      overrideId,
      revocationReason: reason,
    })
  }

  const handleCreateOverride = async (data: CreatePermissionOverrideInput) => {
    try {
      await createMutation.mutateAsync(data)
      return true
    } catch {
      return false
    }
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">
              {t('security.overrides.title')}
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t('security.overrides.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to={'/settings/security' as any}
            className="inline-flex items-center text-xs text-muted-foreground hover:text-white"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            {t('security.title')}
          </Link>

          <PermissionOverrideDialog
            permissions={permissions}
            employees={employeesData?.employees || []}
            branches={targetsData?.branches || []}
            warehouses={targetsData?.warehouses || []}
            onSubmitOverride={handleCreateOverride}
          />
        </div>
      </div>

      {/* Overrides Table */}
      <PermissionOverridesTable
        overrides={overridesData?.overrides || []}
        isLoading={isLoadingOverrides}
        onRevoke={handleRevoke}
      />
    </div>
  )
}
