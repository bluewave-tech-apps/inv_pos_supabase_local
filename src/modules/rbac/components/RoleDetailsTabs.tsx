/**
 * Role Details Tabs Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/RoleDetailsTabs
 */

import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import {
  Shield,
  KeyRound,
  Users,
  Lock,
  Store,
  ChevronRight,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { RoleSalesChannelConfigTab } from '@/modules/sales-channels/components/RoleSalesChannelConfigTab'

interface RoleDetailsData {
  id: string
  key: string
  name: string
  description: string | null
  roleType: string
  isSystemProtected: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
  permissions: Array<{
    id: string
    key: string
    displayName: string
    moduleKey: string
    moduleName: string
    sensitivity: string
  }>
  assignedStaff: Array<{
    assignmentId: string
    employeeId: string
    employeeName: string
    email: string
    branchName: string
    scopeType: string
    effectiveFrom: string
  }>
}

interface RoleDetailsTabsProps {
  role: RoleDetailsData
  onDeactivate?: () => void
}

export function RoleDetailsTabs({ role, onDeactivate }: RoleDetailsTabsProps) {
  const { t, i18n } = useTranslation()
  const [activeTab, setActiveTab] = useState<'overview' | 'permissions' | 'staff' | 'channels'>('overview')

  return (
    <div className="space-y-6">
      {/* Role Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-400 font-bold border border-amber-500/30">
            <Shield className="h-7 w-7" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-xl font-bold text-foreground tracking-tight">{role.name}</h2>
              <span className="font-mono text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded">
                {role.key}
              </span>
              <span className="rounded bg-secondary px-2 py-0.5 text-[10px] font-bold text-foreground/85">
                {role.roleType}
              </span>
              {role.isSystemProtected && (
                <span className="flex items-center gap-1 rounded bg-red-500/10 border border-red-500/30 px-2 py-0.5 text-[10px] text-red-400 font-bold">
                  <Lock className="h-3 w-3" />
                  {t('security.roles.systemProtected')}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1 max-w-xl">{role.description || t('security.roles.noDescription')}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link to={'/settings/security/role-matrix' as any}>
            <Button className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold text-xs">
              {t('security.roles.openInMatrix')}
            </Button>
          </Link>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <button
          onClick={() => setActiveTab('overview')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'overview'
              ? 'bg-primary text-primary-foreground font-bold'
              : 'text-muted-foreground hover:text-white hover:bg-secondary/80'
          }`}
        >
          {t('security.roles.tabOverview')}
        </button>

        <button
          onClick={() => setActiveTab('permissions')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'permissions'
              ? 'bg-primary text-primary-foreground font-bold'
              : 'text-muted-foreground hover:text-white hover:bg-secondary/80'
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" />
          {t('security.roles.tabPermissions')} ({role.permissions.length})
        </button>

        <button
          onClick={() => setActiveTab('staff')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'staff'
              ? 'bg-primary text-primary-foreground font-bold'
              : 'text-muted-foreground hover:text-white hover:bg-secondary/80'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          {t('security.roles.tabStaff')} ({role.assignedStaff.length})
        </button>

        <button
          onClick={() => setActiveTab('channels')}
          className={`flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors ${
            activeTab === 'channels'
              ? 'bg-primary text-primary-foreground font-bold'
              : 'text-muted-foreground hover:text-white hover:bg-secondary/80'
          }`}
        >
          <Store className="h-3.5 w-3.5" />
          Sales Channels
        </button>
      </div>

      {/* TAB 1: Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="border-border bg-card text-foreground">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-foreground/85">{t('security.roles.metadataTitle')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">{t('security.roles.programmaticKey')}</span>
                <span className="font-mono text-amber-400">{role.key}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">{t('security.roles.roleClassification')}</span>
                <span className="text-foreground font-medium">{role.roleType} {t('security.roles.roleClassificationSuffix')}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">{t('security.roles.systemLockProtection')}</span>
                <span className={role.isSystemProtected ? 'text-red-400 font-bold' : 'text-muted-foreground'}>
                  {role.isSystemProtected ? t('security.roles.protectedFromDeletion') : t('security.roles.customConfigurable')}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-muted-foreground">{t('security.roles.lastModified')}</span>
                <span className="font-mono text-foreground/85">
                  {new Date(role.updatedAt).toLocaleDateString(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US')}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card text-foreground">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-foreground/85">{t('security.roles.grantSummary')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">{t('security.roles.totalGrantedActions')}</span>
                <span className="font-bold text-foreground text-sm">{role.permissions.length}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-muted-foreground">{t('security.roles.activeStaffAssignments')}</span>
                <span className="font-bold text-amber-400 text-sm">{role.assignedStaff.length}</span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-muted-foreground">{t('security.roles.operationalStatus')}</span>
                <span className="font-semibold text-emerald-400">
                  {role.isActive ? t('common.status.active') : t('common.status.inactive')}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: Permissions */}
      {activeTab === 'permissions' && (
        <div className="space-y-2">
          {role.permissions.length === 0 ? (
            <Card className="border-border bg-card p-8 text-center text-muted-foreground text-xs">
              {t('security.roles.noPermissionsAssigned')}
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {role.permissions.map((p) => (
                <div
                  key={p.id}
                  className="rounded-lg border border-border bg-card p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-xs text-foreground truncate">{p.displayName}</span>
                    <span className="rounded bg-secondary px-1.5 py-0.5 text-[9px] font-mono text-muted-foreground">
                      {p.moduleName}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-amber-400/90 truncate">{p.key}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Staff */}
      {activeTab === 'staff' && (
        <div className="space-y-2">
          {role.assignedStaff.length === 0 ? (
            <Card className="border-border bg-card p-8 text-center text-muted-foreground text-xs">
              {t('security.roles.noStaffAssigned')}
            </Card>
          ) : (
            role.assignedStaff.map((st) => (
              <Card key={st.assignmentId} className="border-border bg-card text-foreground">
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-foreground text-sm">{st.employeeName}</span>
                      <span className="rounded bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 text-[10px] text-blue-400 font-semibold">
                        {st.scopeType} {t('security.roles.scopeSuffix')}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {st.email} &bull; {st.branchName}
                    </p>
                  </div>

                  <Link to={`/employees/${st.employeeId}` as any}>
                    <Button variant="ghost" size="sm" className="text-xs text-foreground/85 hover:text-white">
                      {t('security.roles.viewProfile')}
                      <ChevronRight className="ml-1 h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB 4: Sales Channels */}
      {activeTab === 'channels' && <RoleSalesChannelConfigTab roleId={role.id} />}
    </div>
  )
}

