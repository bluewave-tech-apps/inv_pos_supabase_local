/**
 * Employee Details Tabs Component
 * Upgraded with Interactive Enterprise RBAC: Direct Role Assignment & Permission Overrides
 * @module modules/employees/components/EmployeeDetailsTabs
 */

import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  User,
  Shield,
  Building2,
  GitBranch,
  Calendar,
  Mail,
  Phone,
  Briefcase,
  CheckCircle,
  Clock,
  Ban,
  Sliders,
  History,
  Plus,
  Trash2,
  ExternalLink,
  ShieldAlert,
  Loader2,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import type { EmployeeDetail } from '../types/employee.types'
import {
  createRoleAssignmentServerFn,
  revokeRoleAssignmentServerFn,
  getScopeTargetsServerFn,
} from '@/modules/rbac/api/assignments.server'
import { getRolesServerFn } from '@/modules/rbac/api/roles.server'
import { getPermissionsCatalogServerFn } from '@/modules/rbac/api/permissions.server'
import {
  createPermissionOverrideServerFn,
  revokePermissionOverrideServerFn,
} from '@/modules/rbac/api/overrides.server'
import { RoleAssignmentDialog } from '@/modules/rbac/components/RoleAssignmentDialog'
import { PermissionOverrideDialog } from '@/modules/rbac/components/PermissionOverrideDialog'
import type { CreateRoleAssignmentInput } from '@/modules/rbac/schemas/assignment.schema'
import type { CreatePermissionOverrideInput } from '@/modules/rbac/schemas/override.schema'

interface EmployeeDetailsTabsProps {
  employee: EmployeeDetail
  onDeactivate?: () => void
}

export function EmployeeDetailsTabs({ employee, onDeactivate }: EmployeeDetailsTabsProps) {
  const { t, i18n } = useTranslation()
  const [activeTab, setActiveTab] = useState<'profile' | 'roles' | 'overrides'>('profile')
  const queryClient = useQueryClient()

  // 1. Fetch reference data for dialogs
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

  // Format this single employee for dialog select default
  const employeeAsListItem = [employee]

  // Role Assignment Handlers
  const handleCreateAssignment = async (data: CreateRoleAssignmentInput) => {
    try {
      await createRoleAssignmentServerFn({ data: { ...data, employeeId: employee.id } })
      queryClient.invalidateQueries({ queryKey: ['employee', employee.id] })
      queryClient.invalidateQueries({ queryKey: ['employees'] })
      return true
    } catch (err) {
      console.error('Failed to assign role:', err)
      return false
    }
  }

  const handleRevokeRole = async (assignmentId: string, roleName: string) => {
    const reason = window.prompt(
      `Enter administrative justification for revoking role '${roleName}':`
    )
    if (!reason || !reason.trim()) return

    try {
      await revokeRoleAssignmentServerFn({
        data: { assignmentId, revocationReason: reason.trim() },
      })
      queryClient.invalidateQueries({ queryKey: ['employee', employee.id] })
      queryClient.invalidateQueries({ queryKey: ['employees'] })
    } catch (err) {
      console.error('Failed to revoke role assignment:', err)
      alert('Failed to revoke role assignment.')
    }
  }

  // Permission Override Handlers
  const handleCreateOverride = async (data: CreatePermissionOverrideInput) => {
    try {
      await createPermissionOverrideServerFn({ data: { ...data, employeeId: employee.id } })
      queryClient.invalidateQueries({ queryKey: ['employee', employee.id] })
      return true
    } catch (err: any) {
      console.error('Failed to create override:', err)
      alert(err.message || 'Failed to create permission override.')
      return false
    }
  }

  const handleRevokeOverride = async (overrideId: string, permKey: string) => {
    const reason = window.prompt(
      `Enter administrative justification for revoking override '${permKey}':`
    )
    if (!reason || !reason.trim()) return

    try {
      await revokePermissionOverrideServerFn({
        data: { overrideId, revocationReason: reason.trim() },
      })
      queryClient.invalidateQueries({ queryKey: ['employee', employee.id] })
    } catch (err) {
      console.error('Failed to revoke override:', err)
      alert('Failed to revoke permission override.')
    }
  }

  return (
    <div className="space-y-6">
      {/* Employee Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400 font-bold text-xl border border-amber-500/30">
            {employee.firstName[0]}
            {employee.lastName[0]}
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-foreground tracking-tight">{employee.fullName}</h2>
              <span className="font-mono text-xs text-muted-foreground bg-secondary px-2 py-0.5 rounded">
                {employee.employeeNumber}
              </span>
              {employee.isAuthLinked ? (
                <span className="rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                  Supabase Linked
                </span>
              ) : (
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                  Unlinked
                </span>
              )}
              {employee.managedBranch && (
                <span className="rounded-full bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 text-[11px] font-semibold text-amber-400 flex items-center gap-1">
                  <GitBranch className="h-3 w-3" />
                  {t('employees.detail.branchManager', 'Branch Manager')}: {employee.managedBranch.branchCode}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {employee.jobTitle || 'Corporate Staff'} &bull; {employee.primaryBranchName || 'No Branch'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Deep link to security diagnosis */}
          <Link
            to={`/settings/security/users/${employee.id}` as any}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 text-xs font-semibold transition-colors"
          >
            <Shield className="h-3.5 w-3.5" />
            Security Diagnosis & Trace
          </Link>

          {employee.status === 'ACTIVE' && (
            <Button
              variant="outline"
              onClick={onDeactivate}
              className="border-red-500/30 text-red-400 hover:bg-red-950/40 hover:text-red-300"
            >
              <Ban className="mr-1.5 h-4 w-4" />
              {t('employees.detail.deactivateBtn')}
            </Button>
          )}
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <button
          onClick={() => setActiveTab('profile')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'profile'
              ? 'bg-primary text-primary-foreground font-bold shadow-md'
              : 'text-muted-foreground hover:text-white hover:bg-secondary/80'
          }`}
        >
          <User className="h-3.5 w-3.5" />
          {t('employees.detail.tabOverview')}
        </button>

        <button
          onClick={() => setActiveTab('roles')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'roles'
              ? 'bg-primary text-primary-foreground font-bold shadow-md'
              : 'text-muted-foreground hover:text-white hover:bg-secondary/80'
          }`}
        >
          <Shield className="h-3.5 w-3.5" />
          {t('employees.detail.tabRoles')} ({employee.roles.length})
        </button>

        <button
          onClick={() => setActiveTab('overrides')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'overrides'
              ? 'bg-primary text-primary-foreground font-bold shadow-md'
              : 'text-muted-foreground hover:text-white hover:bg-secondary/80'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          {t('security.overrides.title')} ({employee.overrides.length})
        </button>
      </div>

      {/* TAB 1: Profile Overview */}
      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border-border bg-card text-foreground">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-foreground/85">
                {t('employees.detail.personalInfo')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" /> {t('employees.detail.email')}
                </span>
                <span className="font-mono text-foreground">{employee.email}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" /> {t('employees.detail.phone')}
                </span>
                <span className="text-foreground">{employee.phone || '—'}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Briefcase className="h-3.5 w-3.5" /> {t('admin.deptLabel')}
                </span>
                <span className="text-foreground">{employee.departmentName || 'General Staff'}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5" /> {t('employees.detail.primaryBranch')}
                </span>
                <span className="text-foreground">{employee.primaryBranchName || 'Unassigned'}</span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-amber-400" /> {t('employees.detail.managedBranch', 'Managed Branch')}
                </span>
                <span className="font-semibold text-amber-400">
                  {employee.managedBranch
                    ? `${employee.managedBranch.name} (${employee.managedBranch.branchCode})`
                    : t('employees.detail.none', 'None')}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card text-foreground">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-foreground/85">
                {t('employees.detail.tabActivity')}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">{t('employees.table.colStatus')}</span>
                <span className="font-semibold text-amber-400">{employee.status}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">{t('employees.detail.invitedAt')}</span>
                <span className="text-foreground/85 font-mono">
                  {employee.invitedAt ? new Date(employee.invitedAt).toLocaleDateString(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US') : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">{t('employees.detail.joinedAt')}</span>
                <span className="text-foreground/85 font-mono">
                  {employee.joinedAt ? new Date(employee.joinedAt).toLocaleDateString(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US') : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-muted-foreground">{t('employees.detail.createdAt')}</span>
                <span className="text-foreground/85 font-mono">
                  {new Date(employee.createdAt).toLocaleDateString(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US')}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: Assigned Roles & Scopes */}
      {activeTab === 'roles' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-muted-foreground">
              Active operational roles granted to this employee with operational scope bounds.
            </div>

            {/* Direct role assignment dialog */}
            <RoleAssignmentDialog
              roles={allRoles}
              employees={employeeAsListItem}
              branches={targetsData?.branches}
              warehouses={targetsData?.warehouses}
              defaultEmployeeId={employee.id}
              onSubmitAssignment={handleCreateAssignment}
              trigger={
                <Button className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold gap-1.5 text-xs h-8">
                  <Plus className="h-3.5 w-3.5" />
                  {t('security.assignments.assignRole')}
                </Button>
              }
            />
          </div>

          {employee.roles.length === 0 ? (
            <Card className="border-border bg-card p-8 text-center text-muted-foreground text-xs">
              {t('employees.detail.noRoles')}
            </Card>
          ) : (
            employee.roles.map((r) => (
              <Card key={r.assignmentId} className="border-border bg-card text-foreground">
                <CardContent className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 font-bold border border-amber-500/20">
                      <Shield className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-foreground text-sm">{r.roleName}</span>
                        <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                          {r.roleType}
                        </span>
                        <span className="rounded bg-blue-500/10 border border-blue-500/20 px-1.5 py-0.5 text-[10px] font-medium text-blue-400">
                          {r.scopeType} {t('security.roles.colScope')}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-1">
                        {t('security.assignments.colValidFrom')} {new Date(r.effectiveFrom).toLocaleDateString(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US')}
                        {r.effectiveTo ? ` ${t('admin.to')} ${new Date(r.effectiveTo).toLocaleDateString(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US')}` : ` (${t('security.assignments.indefinite')})`}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                      {r.status}
                    </span>

                    {r.status === 'ACTIVE' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRevokeRole(r.assignmentId, r.roleName)}
                        className="h-7 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 gap-1"
                      >
                        <Trash2 className="h-3 w-3" />
                        {t('common.actions.remove')}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB 3: Individual Permission Overrides */}
      {activeTab === 'overrides' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-muted-foreground">
              Exceptional GRANT or strict DENY rules configured for this employee.
            </div>

            {/* Direct override creation dialog */}
            <PermissionOverrideDialog
              permissions={allPermissions}
              employees={employeeAsListItem}
              branches={targetsData?.branches}
              warehouses={targetsData?.warehouses}
              defaultEmployeeId={employee.id}
              onSubmitOverride={handleCreateOverride}
              trigger={
                <Button className="bg-primary hover:bg-primary-hover text-primary-foreground font-bold gap-1.5 text-xs h-8">
                  <Plus className="h-3.5 w-3.5" />
                  {t('security.overrides.createOverride')}
                </Button>
              }
            />
          </div>

          {employee.overrides.length === 0 ? (
            <Card className="border-border bg-card p-8 text-center text-muted-foreground text-xs">
              {t('security.overrides.noOverrides')}
            </Card>
          ) : (
            employee.overrides.map((ov) => (
              <Card key={ov.id} className="border-border bg-card text-foreground">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${
                          ov.effect === 'DENY'
                            ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                            : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        }`}
                      >
                        {ov.effect}
                      </span>
                      <span className="font-mono text-xs text-foreground">{ov.permissionKey}</span>
                      <span className="text-xs text-muted-foreground">({ov.permissionDisplayName})</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {t('security.overrides.colReason')}: <span className="text-foreground/85 italic">"{ov.reason}"</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{ov.status}</span>

                    {ov.status === 'ACTIVE' && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRevokeOverride(ov.id, ov.permissionKey)}
                        className="h-7 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 gap-1"
                      >
                        <Trash2 className="h-3 w-3" />
                        {t('common.actions.remove')}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  )
}
