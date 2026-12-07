/**
 * Employee Authorization Profile & Decision Trace Inspector
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/AuthorizationProfileView
 */

import React, { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Building,
  Warehouse,
  Globe,
  User,
  CheckCircle,
  XCircle,
  Search,
  Filter,
  Monitor,
  Layers,
  Key,
  PlusCircle,
  Ban,
  Undo2,
  Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { EmployeeAuthorizationSummary, PermissionEntity } from '../types/rbac.types'

interface AuthorizationProfileViewProps {
  profile: EmployeeAuthorizationSummary
  allPermissions?: PermissionEntity[]
  onQuickOverride?: (permissionId: string, effect: 'GRANT' | 'DENY') => Promise<void>
  onRevokeOverride?: (overrideId: string) => Promise<void>
}

type OverrideItem = EmployeeAuthorizationSummary['overrides'][number]

export function AuthorizationProfileView({
  profile,
  allPermissions = [],
  onQuickOverride,
  onRevokeOverride,
}: AuthorizationProfileViewProps) {
  const { t, i18n } = useTranslation()
  const [activeTab, setActiveTab] = useState<'permissions' | 'roles' | 'overrides' | 'screens'>('permissions')
  const [permSearch, setPermSearch] = useState('')
  const [moduleFilter, setModuleFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'granted' | 'denied'>('all')
  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null)

  const effectiveSet = new Set<string>(profile.effectivePermissions)
  const isTargetSuperAdmin =
    profile.roles.some((r) => r.roleKey === 'super_admin') ||
    effectiveSet.has('*') ||
    effectiveSet.has('system.super_admin')

  // Map of override keys
  const overrideMap = new Map<string, OverrideItem>(
    profile.overrides.map((o: OverrideItem) => [o.permissionKey, o])
  )

  const permissionEntityByKey = useMemo(() => {
    const map = new Map<string, PermissionEntity>()
    for (const p of allPermissions) {
      map.set(p.key, p)
    }
    return map
  }, [allPermissions])

  const allRelevantPermissions = useMemo(
    () =>
      Array.from(
        new Set<string>([
          ...allPermissions.map((p) => p.key),
          ...profile.effectivePermissions,
          ...profile.overrides.map((o: OverrideItem) => o.permissionKey),
        ])
      ).filter((key) => key !== '*' && key !== 'system.super_admin'),
    [allPermissions, profile.effectivePermissions, profile.overrides]
  )

  const moduleOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of allPermissions) {
      if (p.module?.key) {
        map.set(p.module.key, p.module.name || p.module.key)
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]))
  }, [allPermissions])

  const filteredPermissions = useMemo(() => {
    const q = permSearch.trim().toLowerCase()
    return allRelevantPermissions.filter((key: string) => {
      const isGranted = isTargetSuperAdmin || effectiveSet.has(key)
      if (statusFilter === 'granted' && !isGranted) return false
      if (statusFilter === 'denied' && isGranted) return false

      const entity = permissionEntityByKey.get(key)
      if (moduleFilter !== 'all' && entity?.module?.key !== moduleFilter) {
        return false
      }

      if (!q) return true
      return (
        key.toLowerCase().includes(q) ||
        (entity?.displayName || '').toLowerCase().includes(q) ||
        (entity?.module?.name || '').toLowerCase().includes(q) ||
        (entity?.module?.key || '').toLowerCase().includes(q)
      )
    })
  }, [allRelevantPermissions, effectiveSet, isTargetSuperAdmin, statusFilter, moduleFilter, permSearch, permissionEntityByKey])

  const handleQuickAction = async (
    key: string,
    action: () => Promise<void>
  ) => {
    setPendingActionKey(key)
    try {
      await action()
    } finally {
      setPendingActionKey(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Employee Identity Banner */}
      <div className="p-5 rounded-2xl bg-card border border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-tr from-amber-600 to-amber-400 text-slate-950 font-black text-xl flex items-center justify-center shadow-lg shadow-amber-500/10">
            {profile.fullName.charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-foreground">{profile.fullName}</h2>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                {profile.status}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mt-1">
              <span>{profile.email}</span>
              <span>•</span>
              <span>Emp ID: #{profile.employeeId}</span>
              <span>•</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                Auth UUID: {profile.authUserId || 'Unlinked'}
              </span>
            </div>
          </div>
        </div>

        {/* Quick KPI stats */}
        <div className="flex items-center gap-2 border-t md:border-t-0 md:border-l border-border pt-3 md:pt-0 md:pl-5">
          <div className="px-3 py-1.5 rounded-lg bg-card border border-border text-center">
            <div className="text-base font-bold text-amber-400">{profile.roles.length}</div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">{t('security.userProfile.rolesKpi')}</div>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-card border border-border text-center">
            <div className="text-base font-bold text-emerald-400">
              {profile.effectivePermissions.length}
            </div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
              {t('security.userProfile.permsKpi')}
            </div>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-card border border-border text-center">
            <div className="text-base font-bold text-rose-400">{profile.overrides.length}</div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
              {t('security.userProfile.overridesKpi')}
            </div>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-card border border-border text-center">
            <div className="text-base font-bold text-blue-400">
              {profile.accessibleScreens.length}
            </div>
            <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
              {t('security.userProfile.screensKpi')}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <button
          onClick={() => setActiveTab('permissions')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'permissions'
              ? 'bg-primary text-primary-foreground font-bold'
              : 'text-muted-foreground hover:text-white hover:bg-secondary/80'
          }`}
        >
          <Key className="h-3.5 w-3.5" />
          {t('security.userProfile.tabPermissions')} ({profile.effectivePermissions.length})
        </button>

        <button
          onClick={() => setActiveTab('roles')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'roles'
              ? 'bg-primary text-primary-foreground font-bold'
              : 'text-muted-foreground hover:text-white hover:bg-secondary/80'
          }`}
        >
          <Shield className="h-3.5 w-3.5" />
          {t('security.userProfile.tabRoles')} ({profile.roles.length})
        </button>

        <button
          onClick={() => setActiveTab('overrides')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'overrides'
              ? 'bg-primary text-primary-foreground font-bold'
              : 'text-muted-foreground hover:text-white hover:bg-secondary/80'
          }`}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          {t('security.userProfile.tabOverrides')} ({profile.overrides.length})
        </button>

        <button
          onClick={() => setActiveTab('screens')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'screens'
              ? 'bg-primary text-primary-foreground font-bold'
              : 'text-muted-foreground hover:text-white hover:bg-secondary/80'
          }`}
        >
          <Monitor className="h-3.5 w-3.5" />
          {t('security.userProfile.tabScreens')} ({profile.accessibleScreens.length})
        </button>
      </div>

      {/* Tab 1: Effective Permissions & Traces */}
      {activeTab === 'permissions' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder={t('security.userProfile.searchPermissionPlaceholder')}
                  value={permSearch}
                  onChange={(e) => setPermSearch(e.target.value)}
                  className="pl-8 text-xs h-9 border-border bg-card text-foreground"
                />
              </div>

              {moduleOptions.length > 0 && (
                <select
                  value={moduleFilter}
                  onChange={(e) => setModuleFilter(e.target.value)}
                  className="h-9 rounded-md border border-border bg-card px-3 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="all">{t('security.userProfile.allModules')}</option>
                  {moduleOptions.map(([modKey, modName]) => (
                    <option key={modKey} value={modKey}>
                      {modName}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center gap-1 bg-card border border-border p-0.5 rounded-lg text-xs">
              <button
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 rounded font-medium ${
                  statusFilter === 'all'
                    ? 'bg-primary text-primary-foreground font-bold'
                    : 'text-muted-foreground hover:text-white'
                }`}
              >
                {t('security.userProfile.all')}
              </button>
              <button
                onClick={() => setStatusFilter('granted')}
                className={`px-2.5 py-1 rounded font-medium ${
                  statusFilter === 'granted'
                    ? 'bg-emerald-600 text-white font-bold'
                    : 'text-muted-foreground hover:text-white'
                }`}
              >
                {t('security.userProfile.granted')}
              </button>
              <button
                onClick={() => setStatusFilter('denied')}
                className={`px-2.5 py-1 rounded font-medium ${
                  statusFilter === 'denied'
                    ? 'bg-rose-600 text-white font-bold'
                    : 'text-muted-foreground hover:text-white'
                }`}
              >
                {t('security.userProfile.denied')}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card overflow-hidden divide-y divide-slate-800/60">
            {filteredPermissions.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                {t('security.userProfile.noMatchingPerms')}
              </div>
            ) : (
              filteredPermissions.slice(0, 200).map((key) => {
                const isGranted = isTargetSuperAdmin || effectiveSet.has(key)
                const override = overrideMap.get(key)
                const permEntity = permissionEntityByKey.get(key)
                const isBusy = pendingActionKey === key

                return (
                  <div
                    key={key}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-secondary/80 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {isGranted ? (
                        <div className="h-7 w-7 shrink-0 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
                          <CheckCircle className="h-4 w-4" />
                        </div>
                      ) : (
                        <div className="h-7 w-7 shrink-0 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20 flex items-center justify-center">
                          <XCircle className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="text-xs font-mono font-bold text-foreground">{key}</code>
                          {permEntity?.displayName && (
                            <span className="text-[11px] text-foreground/85 truncate">
                              {permEntity.displayName}
                            </span>
                          )}
                          {permEntity?.module?.key && (
                            <span className="rounded bg-secondary px-1.5 py-0.2 font-mono text-[9px] text-muted-foreground">
                              {permEntity.module.key}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-0.5">
                          {override ? (
                            override.effect === 'DENY' ? (
                              <span className="text-rose-400 font-semibold">
                                {t('security.userProfile.explicitDenyTrace', { reason: override.reason })}
                              </span>
                            ) : (
                              <span className="text-emerald-400 font-semibold">
                                {t('security.userProfile.explicitGrantTrace', { reason: override.reason })}
                              </span>
                            )
                          ) : isGranted ? (
                            <span className="text-muted-foreground">
                              {t('security.userProfile.grantedThroughRole')}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">
                              {t('security.userProfile.defaultDeny')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {override && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                            override.effect === 'DENY'
                              ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                              : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          }`}
                        >
                          {t('security.userProfile.overrideBadge', { effect: override.effect })}
                        </span>
                      )}
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded ${
                          isGranted
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-rose-500/10 text-rose-400'
                        }`}
                      >
                        {isGranted ? t('security.userProfile.allowed') : t('security.userProfile.blocked')}
                      </span>

                      {isTargetSuperAdmin ? (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">
                          {t('security.userProfile.superAdminLockedPerm')}
                        </span>
                      ) : (
                        permEntity &&
                        (onQuickOverride || onRevokeOverride) && (
                        <div className="flex items-center gap-1.5 ml-1">
                          {override && onRevokeOverride && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() =>
                                handleQuickAction(key, () => onRevokeOverride(override.id))
                              }
                              className="h-7 px-2 text-[11px] border-border bg-card text-foreground/85 hover:text-white gap-1"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Undo2 className="h-3 w-3" />
                              )}
                              {t('security.userProfile.revokeOverrideAction', 'Revoke Override')}
                            </Button>
                          )}
                          {!isGranted && onQuickOverride && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() =>
                                handleQuickAction(key, () => onQuickOverride(permEntity.id, 'GRANT'))
                              }
                              className="h-7 px-2 text-[11px] border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 gap-1"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <PlusCircle className="h-3 w-3" />
                              )}
                              {t('security.userProfile.grantAction', 'Grant')}
                            </Button>
                          )}
                          {isGranted && onQuickOverride && override?.effect !== 'DENY' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isBusy}
                              onClick={() =>
                                handleQuickAction(key, () => onQuickOverride(permEntity.id, 'DENY'))
                              }
                              className="h-7 px-2 text-[11px] border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 gap-1"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Ban className="h-3 w-3" />
                              )}
                              {t('security.userProfile.denyAction', 'Deny')}
                            </Button>
                          )}
                        </div>
                        )
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Assigned Roles */}
      {activeTab === 'roles' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {profile.roles.length === 0 ? (
            <div className="col-span-2 p-8 text-center text-xs text-muted-foreground rounded-xl border border-border bg-card">
              {t('security.userProfile.noRoles')}
            </div>
          ) : (
            profile.roles.map((r: { roleId: string; roleName: string; roleKey: string; scopeType: string; targetNames?: string[] }) => (
              <div
                key={r.roleId}
                className="p-4 rounded-xl border border-border bg-card space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-amber-300">{r.roleName}</div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">
                    {r.scopeType}
                  </span>
                </div>
                <code className="text-[11px] font-mono text-muted-foreground">{r.roleKey}</code>
                {r.targetNames && r.targetNames.length > 0 && (
                  <div className="pt-2 flex flex-wrap gap-1">
                    {r.targetNames.map((t: string, idx: number) => (
                      <span
                        key={idx}
                        className="text-[11px] px-2 py-0.5 rounded bg-secondary text-foreground/85"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 3: Overrides */}
      {activeTab === 'overrides' && (
        <div className="space-y-3">
          {profile.overrides.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground rounded-xl border border-border bg-card">
              {t('security.userProfile.noOverrides')}
            </div>
          ) : (
            profile.overrides.map((o: OverrideItem) => (
              <div
                key={o.id}
                className="p-4 rounded-xl border border-border bg-card flex items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <code className="text-xs font-mono font-bold text-foreground">
                      {o.permissionKey}
                    </code>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                        o.effect === 'DENY'
                          ? 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                          : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      }`}
                    >
                      {o.effect}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">{o.reason}</div>
                </div>
                <div className="flex items-center gap-3">
                  {o.expiresAt && (
                    <div className="text-right text-xs text-muted-foreground">
                      {t('security.userProfile.expires', { date: new Date(o.expiresAt).toLocaleDateString(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US') })}
                    </div>
                  )}
                  {!isTargetSuperAdmin && onRevokeOverride && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={pendingActionKey === o.id}
                      onClick={() => handleQuickAction(o.id, () => onRevokeOverride(o.id))}
                      className="h-7 px-2.5 text-[11px] border-border bg-card text-foreground/85 hover:text-white gap-1"
                    >
                      {pendingActionKey === o.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Undo2 className="h-3 w-3" />
                      )}
                      {t('security.userProfile.revokeOverrideAction')}
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 4: Accessible Screens */}
      {activeTab === 'screens' && (
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap gap-2">
            {profile.accessibleScreens.map((screen: string) => (
              <span
                key={screen}
                className="text-xs px-2.5 py-1 rounded-lg bg-card border border-border text-foreground/85 font-mono"
              >
                {screen}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
