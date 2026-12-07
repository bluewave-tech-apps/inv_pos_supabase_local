/**
 * Interactive Role Permission Matrix Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/RolePermissionMatrix
 */

import React, { useState, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Shield,
  Search,
  Check,
  RotateCcw,
  Save,
  CheckSquare,
  Square,
  ChevronDown,
  ChevronRight,
  Layers,
  Lock,
  Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import type { RoleEntity } from '../types/rbac.types'
import type { PermissionCatalogItem } from '../api/permissions.server'

interface RolePermissionMatrixProps {
  roles: RoleEntity[]
  permissions: PermissionCatalogItem[]
  onSave?: (roleId: string, addedIds: string[], removedIds: string[]) => Promise<void>
  isSaving?: boolean
}

export function RolePermissionMatrix({
  roles,
  permissions,
  onSave,
  isSaving,
}: RolePermissionMatrixProps) {
  const { t } = useTranslation()
  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[0]?.id || '')
  const [search, setSearch] = useState('')
  const [collapsedModules, setCollapsedModules] = useState<Record<string, boolean>>({})

  // Find currently selected role
  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId),
    [roles, selectedRoleId]
  )

  const isSuperAdminRole = selectedRole?.key === 'super_admin'

  // Track granted permission IDs for currently selected role
  const initialGrantedSet = useMemo(() => {
    if (!selectedRole || !selectedRole.permissions) return new Set<string>()
    return new Set(selectedRole.permissions.map((p) => p.id))
  }, [selectedRole])

  const [currentGrantedSet, setCurrentGrantedSet] = useState<Set<string>>(new Set())

  // Sync state when role changes
  React.useEffect(() => {
    setCurrentGrantedSet(new Set(initialGrantedSet))
  }, [initialGrantedSet])

  // Group permissions by module then resource
  const groupedPermissions = useMemo(() => {
    const groups: Record<
      string,
      {
        moduleName: string
        resources: Record<string, PermissionCatalogItem[]>
      }
    > = {}

    for (const p of permissions) {
      if (search) {
        const matches =
          p.displayName.toLowerCase().includes(search.toLowerCase()) ||
          p.key.toLowerCase().includes(search.toLowerCase()) ||
          p.resource.toLowerCase().includes(search.toLowerCase()) ||
          p.action.toLowerCase().includes(search.toLowerCase())
        if (!matches) continue
      }

      const modKey = p.module?.key || 'other'
      const modName = p.module?.name || 'General'

      if (!groups[modKey]) {
        groups[modKey] = { moduleName: modName, resources: {} }
      }

      if (!groups[modKey].resources[p.resource]) {
        groups[modKey].resources[p.resource] = []
      }

      groups[modKey].resources[p.resource].push(p)
    }

    return groups
  }, [permissions, search])

  // Calculate changes
  const { addedIds, removedIds, isDirty } = useMemo(() => {
    const added: string[] = []
    const removed: string[] = []

    for (const id of currentGrantedSet) {
      if (!initialGrantedSet.has(id)) added.push(id)
    }
    for (const id of initialGrantedSet) {
      if (!currentGrantedSet.has(id)) removed.push(id)
    }

    return {
      addedIds: added,
      removedIds: removed,
      isDirty: added.length > 0 || removed.length > 0,
    }
  }, [currentGrantedSet, initialGrantedSet])

  // Toggle single permission
  const togglePermission = (permId: string) => {
    if (isSuperAdminRole) return
    setCurrentGrantedSet((prev) => {
      const next = new Set(prev)
      if (next.has(permId)) {
        next.delete(permId)
      } else {
        next.add(permId)
      }
      return next
    })
  }

  // Toggle all permissions in a module
  const toggleModulePermissions = (modulePerms: PermissionCatalogItem[], selectAll: boolean) => {
    if (isSuperAdminRole) return
    setCurrentGrantedSet((prev) => {
      const next = new Set(prev)
      for (const p of modulePerms) {
        if (selectAll) {
          next.add(p.id)
        } else {
          next.delete(p.id)
        }
      }
      return next
    })
  }

  const toggleModuleCollapse = (modKey: string) => {
    setCollapsedModules((prev) => ({
      ...prev,
      [modKey]: !prev[modKey],
    }))
  }

  const handleSave = async () => {
    if (!selectedRoleId || !onSave) return
    await onSave(selectedRoleId, addedIds, removedIds)
  }

  const handleReset = () => {
    setCurrentGrantedSet(new Set(initialGrantedSet))
  }

  return (
    <div className="space-y-6">
      {/* Top Role Selector & Action Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 rounded-xl border border-border bg-card p-4 shadow-xl">
        <div className="flex items-center gap-3 flex-1 flex-wrap">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              {t('security.matrix.selectRole')}
            </label>
            <select
              value={selectedRoleId}
              onChange={(e) => setSelectedRoleId(e.target.value)}
              className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground font-semibold focus:border-primary focus:outline-none min-w-[220px]"
            >
              <optgroup label={t('security.matrix.systemRoles')}>
                {roles
                  .filter((r) => r.roleType === 'SYSTEM')
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} {r.isSystemProtected ? '🔒' : ''}
                    </option>
                  ))}
              </optgroup>
              <optgroup label={t('security.matrix.businessRoles')}>
                {roles
                  .filter((r) => r.roleType === 'BUSINESS')
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>

          <div className="relative flex-1 max-w-xs mt-5">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={t('security.matrix.searchMatrix')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 text-xs border-border bg-card/80 text-foreground placeholder:text-slate-500 h-9"
            />
          </div>
        </div>

        {/* Change stats & action buttons */}
        <div className="flex items-center gap-2.5">
          {isDirty && (
            <div className="flex items-center gap-2 font-mono text-xs pr-2">
              {addedIds.length > 0 && (
                <span className="text-emerald-400 font-semibold">{t('security.matrix.addedCount', { count: addedIds.length })}</span>
              )}
              {removedIds.length > 0 && (
                <span className="text-red-400 font-semibold">{t('security.matrix.removedCount', { count: removedIds.length })}</span>
              )}
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleReset}
            disabled={!isDirty || isSaving}
            className="border-border text-foreground/85 hover:bg-secondary/80 text-xs h-9"
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            {t('common.actions.reset')}
          </Button>

          <Button
            size="sm"
            onClick={handleSave}
            disabled={isSuperAdminRole || !isDirty || isSaving}
            className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold text-xs h-9 gap-1.5 shadow-md"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t('security.matrix.savingMatrix')}
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                {t('security.matrix.saveChangesWithCount', { count: addedIds.length + removedIds.length })}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Role Summary Banner */}
      {selectedRole && (
        <div className="space-y-2">
          <div className="rounded-lg border border-border bg-card p-4 flex items-center justify-between text-xs">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 font-bold border border-amber-500/20">
                <Shield className="h-4 w-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-foreground text-sm">{selectedRole.name}</span>
                  <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                    {selectedRole.key}
                  </span>
                  <span className="rounded bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-400 font-semibold">
                    {selectedRole.roleType}
                  </span>
                  {selectedRole.isSystemProtected && (
                    <span className="flex items-center gap-1 rounded bg-red-500/10 border border-red-500/30 px-1.5 py-0.5 text-[10px] text-red-400">
                      <Lock className="h-2.5 w-2.5" />
                      {t('security.matrix.protected')}
                    </span>
                  )}
                </div>
                <p className="text-muted-foreground text-[11px] mt-0.5">{selectedRole.description}</p>
              </div>
            </div>

            <div className="text-right font-mono">
              <div className="text-foreground font-bold">{currentGrantedSet.size} / {permissions.length}</div>
              <div className="text-[10px] text-muted-foreground">{t('security.matrix.permissionsActive')}</div>
            </div>
          </div>

          {isSuperAdminRole && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>{t('security.matrix.superAdminLocked')}</span>
            </div>
          )}
        </div>
      )}

      {/* Permission Matrix Grid Grouped by Module */}
      <div className="space-y-4">
        {Object.entries(groupedPermissions).map(([modKey, modGroup]) => {
          const isCollapsed = collapsedModules[modKey]
          const modulePerms = Object.values(modGroup.resources).flat()
          const grantedInModule = modulePerms.filter((p) => currentGrantedSet.has(p.id)).length
          const allSelected = grantedInModule === modulePerms.length && modulePerms.length > 0

          return (
            <Card key={modKey} className="border-border bg-card overflow-hidden shadow-lg">
              <CardHeader className="bg-card/60 border-b border-border py-3 px-4">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => toggleModuleCollapse(modKey)}
                    className="flex items-center gap-2.5 text-left text-foreground hover:text-white transition-colors"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span className="font-bold text-sm text-foreground">{modGroup.moduleName}</span>
                    <span className="rounded bg-secondary px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                      {grantedInModule} {t('security.matrix.of')} {modulePerms.length}
                    </span>
                  </button>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isSuperAdminRole}
                      onClick={() => toggleModulePermissions(modulePerms, !allSelected)}
                      className="h-7 text-[11px] text-muted-foreground hover:text-white disabled:opacity-40"
                    >
                      {allSelected ? t('security.matrix.deselectAll') : t('security.matrix.selectAll')}
                    </Button>
                  </div>
                </div>
              </CardHeader>

              {!isCollapsed && (
                <CardContent className="p-4 space-y-4">
                  {Object.entries(modGroup.resources).map(([resourceName, resPerms]) => (
                    <div key={resourceName} className="space-y-2">
                      <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-muted-foreground border-b border-border/80 pb-1">
                        {t('security.matrix.resource')}: {resourceName}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                        {resPerms.map((perm) => {
                          const isGranted = currentGrantedSet.has(perm.id)

                          return (
                            <div
                              key={perm.id}
                              onClick={() => togglePermission(perm.id)}
                              className={`flex items-start gap-2.5 p-2.5 rounded-lg border select-none transition-all ${
                                isSuperAdminRole ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'
                              } ${
                                isGranted
                                  ? 'border-amber-500/40 bg-amber-500/10 text-white'
                                  : 'border-border/80 bg-card/30 text-muted-foreground hover:border-border-strong'
                              }`}
                            >
                              <div className="mt-0.5">
                                {isGranted ? (
                                  <CheckSquare className="h-4 w-4 text-amber-400 shrink-0" />
                                ) : (
                                  <Square className="h-4 w-4 text-slate-600 shrink-0" />
                                )}
                              </div>
                              <div className="space-y-0.5 flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-semibold text-xs text-foreground truncate">
                                    {perm.displayName}
                                  </span>
                                  {perm.sensitivity !== 'STANDARD' && (
                                    <span
                                      className={`rounded px-1 text-[9px] font-bold ${
                                        perm.sensitivity === 'CRITICAL'
                                          ? 'bg-red-500/20 text-red-400'
                                          : perm.sensitivity === 'SENSITIVE'
                                          ? 'bg-orange-500/20 text-orange-400'
                                          : 'bg-amber-500/20 text-amber-400'
                                      }`}
                                    >
                                      {perm.sensitivity[0]}
                                    </span>
                                  )}
                                </div>
                                <div className="font-mono text-[10px] text-muted-foreground truncate">
                                  {perm.key}
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </CardContent>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}

