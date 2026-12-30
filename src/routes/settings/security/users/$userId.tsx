import React from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Shield, ArrowLeft, Loader2, AlertCircle, Plus, User } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  getEmployeeAuthorizationTraceServerFn,
  createPermissionOverrideServerFn,
  revokePermissionOverrideServerFn,
} from '@/modules/rbac/api/overrides.server'
import {
  createRoleAssignmentServerFn,
  getScopeTargetsServerFn,
} from '@/modules/rbac/api/assignments.server'
import { getRolesServerFn } from '@/modules/rbac/api/roles.server'
import { getPermissionsCatalogServerFn } from '@/modules/rbac/api/permissions.server'
import { RoleAssignmentDialog } from '@/modules/rbac/components/RoleAssignmentDialog'
import { PermissionOverrideDialog } from '@/modules/rbac/components/PermissionOverrideDialog'
import { AuthorizationProfileView } from '@/modules/rbac/components/AuthorizationProfileView'
import { UserSalesChannelConfigCard } from '@/modules/sales-channels/components/UserSalesChannelConfigCard'
import type { CreateRoleAssignmentInput } from '@/modules/rbac/schemas/assignment.schema'
import type { CreatePermissionOverrideInput } from '@/modules/rbac/schemas/override.schema'

export const Route = createFileRoute('/settings/security/users/$userId')({
  component: UserAuthorizationProfilePage,
})

function UserAuthorizationProfilePage() {
  const { t } = useTranslation()
  const { userId } = Route.useParams()
  const queryClient = useQueryClient()

  const {
    data: profile,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['security', 'user-trace', userId],
    queryFn: () => getEmployeeAuthorizationTraceServerFn({ data: { employeeId: userId } }),
  })

  // Reference data for action dialogs
  const { data: allRoles = [] } = useQuery({
    queryKey: ['security', 'roles'],
    queryFn: () => getRolesServerFn(),
    staleTime: 60 * 1000,
  })

  const { data: allPermissions = [] } = useQuery({
    queryKey: ['security', 'permissions'],
    queryFn: () => getPermissionsCatalogServerFn({ data: {} }),
    staleTime: 60 * 1000,
  })

  const { data: targetsData } = useQuery({
    queryKey: ['security', 'scope-targets'],
    queryFn: () => getScopeTargetsServerFn(),
    staleTime: 60 * 1000,
  })

  const employeeAsListItem = profile
    ? [
        {
          id: profile.employeeId,
          authUserId: profile.authUserId,
          employeeNumber: `EMP-${profile.employeeId}`,
          firstName: profile.fullName.split(' ')[0] || 'Staff',
          lastName: profile.fullName.split(' ').slice(1).join(' ') || 'Member',
          fullName: profile.fullName,
          email: profile.email,
          phone: '',
          jobTitle: 'Staff Member',
          status: profile.status as any,
          isAuthLinked: Boolean(profile.authUserId),
          isPasswordChanged: true,
          primaryBranchId: profile.primaryBranchId || '',
          primaryBranchName: '',
          departmentName: '',
          activeRoleNames: profile.roles.map((r) => r.roleName),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ]
    : []

  const handleCreateAssignment = async (data: CreateRoleAssignmentInput) => {
    try {
      await createRoleAssignmentServerFn({ data: { ...data, employeeId: userId } })
      queryClient.invalidateQueries({ queryKey: ['security', 'user-trace', userId] })
      queryClient.invalidateQueries({ queryKey: ['employee', userId] })
      refetch()
      return true
    } catch {
      return false
    }
  }

  const handleCreateOverride = async (data: CreatePermissionOverrideInput) => {
    try {
      await createPermissionOverrideServerFn({ data: { ...data, employeeId: userId } })
      queryClient.invalidateQueries({ queryKey: ['security', 'user-trace', userId] })
      queryClient.invalidateQueries({ queryKey: ['security', 'overrides'] })
      queryClient.invalidateQueries({ queryKey: ['employee', userId] })
      refetch()
      return true
    } catch (err: any) {
      alert(err.message || 'Failed to create override')
      return false
    }
  }

  const handleQuickOverride = async (permissionId: string, effect: 'GRANT' | 'DENY') => {
    try {
      await createPermissionOverrideServerFn({
        data: {
          employeeId: userId,
          permissionId,
          effect,
          scopeType: 'COMPANY',
          reason: t('security.userProfile.inlineReason', 'Managed via Super Admin Security Profile'),
          effectiveFrom: new Date().toISOString().slice(0, 10),
          effectiveTo: null,
          branchId: null,
          warehouseId: null,
        },
      })
      toast.success(t('security.userProfile.overrideCreatedSuccess'))
      queryClient.invalidateQueries({ queryKey: ['security', 'user-trace', userId] })
      queryClient.invalidateQueries({ queryKey: ['security', 'overrides'] })
      queryClient.invalidateQueries({ queryKey: ['employee', userId] })
      queryClient.invalidateQueries({ queryKey: ['auth', 'authorization-profile'] })
      await refetch()
    } catch (err: any) {
      toast.error(err?.message || 'Failed to apply permission override')
    }
  }

  const handleRevokeOverride = async (overrideId: string) => {
    try {
      await revokePermissionOverrideServerFn({
        data: {
          overrideId,
          revocationReason: t(
            'security.userProfile.inlineRevokeReason',
            'Revoked via Super Admin Security Profile'
          ),
        },
      })
      toast.success(t('security.userProfile.overrideRevokedSuccess'))
      queryClient.invalidateQueries({ queryKey: ['security', 'user-trace', userId] })
      queryClient.invalidateQueries({ queryKey: ['security', 'overrides'] })
      queryClient.invalidateQueries({ queryKey: ['employee', userId] })
      queryClient.invalidateQueries({ queryKey: ['auth', 'authorization-profile'] })
      await refetch()
    } catch (err: any) {
      toast.error(err?.message || 'Failed to revoke permission override')
    }
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Shield className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">
              {t('security.userProfile.securityProfile')}
            </h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t('security.userProfile.userEffectivePerms')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Actions */}
          {profile && (
            <>
              <RoleAssignmentDialog
                roles={allRoles}
                employees={employeeAsListItem}
                branches={targetsData?.branches}
                warehouses={targetsData?.warehouses}
                defaultEmployeeId={userId}
                onSubmitAssignment={handleCreateAssignment}
                trigger={
                  <Button className="bg-primary hover:bg-primary-hover text-primary-foreground font-bold gap-1 text-xs h-8">
                    <Plus className="h-3.5 w-3.5" />
                    {t('security.assignments.assignRole')}
                  </Button>
                }
              />

              <PermissionOverrideDialog
                permissions={allPermissions}
                employees={employeeAsListItem}
                branches={targetsData?.branches}
                warehouses={targetsData?.warehouses}
                defaultEmployeeId={userId}
                onSubmitOverride={handleCreateOverride}
                trigger={
                  <Button variant="outline" className="border-border text-foreground hover:text-white gap-1 text-xs h-8">
                    <Plus className="h-3.5 w-3.5" />
                    {t('security.overrides.createOverride')}
                  </Button>
                }
              />

              <Link
                to={`/employees/${userId}` as any}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card/60 text-foreground/85 hover:text-white text-xs font-medium transition-colors"
              >
                <User className="h-3.5 w-3.5" />
                {t('employees.actions.viewProfile')}
              </Link>
            </>
          )}

          <Link
            to={'/settings/security' as any}
            className="inline-flex items-center text-xs text-muted-foreground hover:text-white pl-2"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            {t('security.title')}
          </Link>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-24 text-muted-foreground text-xs gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-primary-text" />
          {t('common.actions.loading')}
        </div>
      ) : error || !profile ? (
        <div className="p-6 rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-400 text-xs space-y-2">
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="h-4 w-4" />
            {t('security.failedMetrics')}
          </div>
          <p>{(error as any)?.message || t('employees.detail.notFound')}</p>
        </div>
      ) : (
        <div className="space-y-6">
          <UserSalesChannelConfigCard employeeId={userId} />
          <AuthorizationProfileView
            profile={profile}
            allPermissions={allPermissions}
            onQuickOverride={handleQuickOverride}
            onRevokeOverride={handleRevokeOverride}
          />
        </div>
      )}
    </div>
  )
}
