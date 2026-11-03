/**
 * Employee Authorization Profile & Decision Trace Inspector
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/AuthorizationProfileView
 */

import React, { useState } from 'react'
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
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import type { EmployeeAuthorizationSummary } from '../types/rbac.types'

interface AuthorizationProfileViewProps {
  profile: EmployeeAuthorizationSummary
}

type OverrideItem = EmployeeAuthorizationSummary['overrides'][number]

export function AuthorizationProfileView({ profile }: AuthorizationProfileViewProps) {
  const { t, i18n } = useTranslation()
  const [activeTab, setActiveTab] = useState<'permissions' | 'roles' | 'overrides' | 'screens'>('permissions')
  const [permSearch, setPermSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'granted' | 'denied'>('all')

  const effectiveSet = new Set<string>(profile.effectivePermissions)

  // Map of override keys
  const overrideMap = new Map<string, OverrideItem>(
    profile.overrides.map((o: OverrideItem) => [o.permissionKey, o])
  )

  const allRelevantPermissions = Array.from(
    new Set<string>([
      ...profile.effectivePermissions,
      ...profile.overrides.map((o: OverrideItem) => o.permissionKey),
    ])
  )

  const filteredPermissions = allRelevantPermissions.filter((key: string) => {
    const isGranted = effectiveSet.has(key)
    if (statusFilter === 'granted' && !isGranted) return false
    if (statusFilter === 'denied' && isGranted) return false

    return key.toLowerCase().includes(permSearch.toLowerCase())
  })

  return (
    <div className="space-y-6">
      {/* Employee Identity Banner */}
      <div className="p-5 rounded-2xl bg-[#111622] border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-tr from-amber-600 to-amber-400 text-slate-950 font-black text-xl flex items-center justify-center shadow-lg shadow-amber-500/10">
            {profile.fullName.charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-white">{profile.fullName}</h2>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                {profile.status}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1">
              <span>{profile.email}</span>
              <span>•</span>
              <span>Emp ID: #{profile.employeeId}</span>
              <span>•</span>
              <span className="font-mono text-[11px] text-slate-500">
                Auth UUID: {profile.authUserId || 'Unlinked'}
              </span>
            </div>
          </div>
        </div>

        {/* Quick KPI stats */}
        <div className="flex items-center gap-2 border-t md:border-t-0 md:border-l border-slate-800 pt-3 md:pt-0 md:pl-5">
          <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-center">
            <div className="text-base font-bold text-amber-400">{profile.roles.length}</div>
            <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">{t('security.userProfile.rolesKpi')}</div>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-center">
            <div className="text-base font-bold text-emerald-400">
              {profile.effectivePermissions.length}
            </div>
            <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
              {t('security.userProfile.permsKpi')}
            </div>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-center">
            <div className="text-base font-bold text-rose-400">{profile.overrides.length}</div>
            <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
              {t('security.userProfile.overridesKpi')}
            </div>
          </div>
          <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-center">
            <div className="text-base font-bold text-blue-400">
              {profile.accessibleScreens.length}
            </div>
            <div className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
              {t('security.userProfile.screensKpi')}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
        <button
          onClick={() => setActiveTab('permissions')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'permissions'
              ? 'bg-amber-500 text-slate-950 font-bold'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
          }`}
        >
          <Key className="h-3.5 w-3.5" />
          {t('security.userProfile.tabPermissions')} ({profile.effectivePermissions.length})
        </button>

        <button
          onClick={() => setActiveTab('roles')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'roles'
              ? 'bg-amber-500 text-slate-950 font-bold'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
          }`}
        >
          <Shield className="h-3.5 w-3.5" />
          {t('security.userProfile.tabRoles')} ({profile.roles.length})
        </button>

        <button
          onClick={() => setActiveTab('overrides')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'overrides'
              ? 'bg-amber-500 text-slate-950 font-bold'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
          }`}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          {t('security.userProfile.tabOverrides')} ({profile.overrides.length})
        </button>

        <button
          onClick={() => setActiveTab('screens')}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            activeTab === 'screens'
              ? 'bg-amber-500 text-slate-950 font-bold'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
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
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <Input
                type="search"
                placeholder={t('security.userProfile.filterPlaceholder')}
                value={permSearch}
                onChange={(e) => setPermSearch(e.target.value)}
                className="pl-8 text-xs h-9 border-slate-800 bg-[#111622] text-white"
              />
            </div>

            <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 p-0.5 rounded-lg text-xs">
              <button
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 rounded font-medium ${
                  statusFilter === 'all'
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t('security.userProfile.all')}
              </button>
              <button
                onClick={() => setStatusFilter('granted')}
                className={`px-2.5 py-1 rounded font-medium ${
                  statusFilter === 'granted'
                    ? 'bg-emerald-600 text-white font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t('security.userProfile.granted')}
              </button>
              <button
                onClick={() => setStatusFilter('denied')}
                className={`px-2.5 py-1 rounded font-medium ${
                  statusFilter === 'denied'
                    ? 'bg-rose-600 text-white font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {t('security.userProfile.denied')}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#111622] overflow-hidden divide-y divide-slate-800/60">
            {filteredPermissions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {t('security.userProfile.noMatchingPerms')}
              </div>
            ) : (
              filteredPermissions.map((key) => {
                const isGranted = effectiveSet.has(key)
                const override = overrideMap.get(key)

                return (
                  <div
                    key={key}
                    className="p-3.5 flex items-center justify-between gap-4 hover:bg-slate-800/20 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      {isGranted ? (
                        <div className="h-7 w-7 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
                          <CheckCircle className="h-4 w-4" />
                        </div>
                      ) : (
                        <div className="h-7 w-7 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20 flex items-center justify-center">
                          <XCircle className="h-4 w-4" />
                        </div>
                      )}
                      <div>
                        <code className="text-xs font-mono font-bold text-white">{key}</code>
                        <div className="text-[11px] text-slate-400 mt-0.5">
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
                            <span className="text-slate-400">
                              {t('security.userProfile.grantedThroughRole')}
                            </span>
                          ) : (
                            <span className="text-slate-500">
                              {t('security.userProfile.defaultDeny')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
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
            <div className="col-span-2 p-8 text-center text-xs text-slate-500 rounded-xl border border-slate-800 bg-[#111622]">
              {t('security.userProfile.noRoles')}
            </div>
          ) : (
            profile.roles.map((r: { roleId: string; roleName: string; roleKey: string; scopeType: string; targetNames?: string[] }) => (
              <div
                key={r.roleId}
                className="p-4 rounded-xl border border-slate-800 bg-[#111622] space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-amber-300">{r.roleName}</div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/10 text-purple-400 border border-purple-500/20">
                    {r.scopeType}
                  </span>
                </div>
                <code className="text-[11px] font-mono text-slate-500">{r.roleKey}</code>
                {r.targetNames && r.targetNames.length > 0 && (
                  <div className="pt-2 flex flex-wrap gap-1">
                    {r.targetNames.map((t: string, idx: number) => (
                      <span
                        key={idx}
                        className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-slate-300"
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
            <div className="p-8 text-center text-xs text-slate-500 rounded-xl border border-slate-800 bg-[#111622]">
              {t('security.userProfile.noOverrides')}
            </div>
          ) : (
            profile.overrides.map((o: OverrideItem) => (
              <div
                key={o.id}
                className="p-4 rounded-xl border border-slate-800 bg-[#111622] flex items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <code className="text-xs font-mono font-bold text-white">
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
                  <div className="text-xs text-slate-400 mt-1">{o.reason}</div>
                </div>
                {o.expiresAt && (
                  <div className="text-right text-xs text-slate-500">
                    {t('security.userProfile.expires', { date: new Date(o.expiresAt).toLocaleDateString(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US') })}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 4: Accessible Screens */}
      {activeTab === 'screens' && (
        <div className="rounded-xl border border-slate-800 bg-[#111622] p-4">
          <div className="flex flex-wrap gap-2">
            {profile.accessibleScreens.map((screen: string) => (
              <span
                key={screen}
                className="text-xs px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 font-mono"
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
