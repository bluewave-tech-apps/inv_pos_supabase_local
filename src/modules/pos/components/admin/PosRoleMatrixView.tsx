import React, { useMemo, useState } from 'react'
import { Check, Lock, Search, Shield, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { PosRoleMatrixEntryDto } from '../../services/pos-employee.service'

export interface PosPermissionCatalogItem {
  key: string
  resource: string
  action: string
  displayName: string
  sensitivity: string
}

export interface PosRoleMatrixViewProps {
  roles: PosRoleMatrixEntryDto[]
  permissions: PosPermissionCatalogItem[]
}

const SENSITIVITY_BADGE: Record<string, string> = {
  CRITICAL: 'border-red-500/40 bg-red-500/10 text-red-300',
  SENSITIVE: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  NORMAL: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
}

export function PosRoleMatrixView({ roles, permissions }: PosRoleMatrixViewProps) {
  const { t } = useTranslation('pos')
  const [search, setSearch] = useState('')
  const [selectedResource, setSelectedResource] = useState<string>('ALL')
  const [selectedRoleKey, setSelectedRoleKey] = useState<string>('ALL')

  const resources = useMemo(() => {
    const set = new Set(permissions.map((p) => p.resource))
    return ['ALL', ...Array.from(set).sort()]
  }, [permissions])

  const rolePermLookup = useMemo(() => {
    const map = new Map<string, Set<string>>()
    for (const r of roles) {
      map.set(r.roleKey, new Set(r.permissionKeys))
    }
    return map
  }, [roles])

  const visibleRoles = useMemo(() => {
    if (selectedRoleKey === 'ALL') return roles
    return roles.filter((r) => r.roleKey === selectedRoleKey)
  }, [roles, selectedRoleKey])

  const filteredPermissions = useMemo(() => {
    const q = search.trim().toLowerCase()
    return permissions.filter((perm) => {
      if (selectedResource !== 'ALL' && perm.resource !== selectedResource) return false
      if (!q) return true
      return (
        perm.key.toLowerCase().includes(q) ||
        perm.displayName.toLowerCase().includes(q) ||
        perm.resource.toLowerCase().includes(q)
      )
    })
  }, [permissions, search, selectedResource])

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {roles.map((role) => {
          const isSelected = selectedRoleKey === role.roleKey
          return (
            <button
              key={role.roleId}
              type="button"
              onClick={() => setSelectedRoleKey(isSelected ? 'ALL' : role.roleKey)}
              className={`rounded-lg border p-4 text-start transition-colors ${
                isSelected
                  ? 'border-amber-500 bg-amber-500/10'
                  : 'border-border bg-card hover:border-primary/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold">
                    <Shield className="h-4 w-4 text-amber-400" />
                    {role.name}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                    {role.roleKey}
                  </div>
                </div>
                <Badge variant="outline" className="text-[11px]">
                  {t('adminExt.roleMatrix.permsCount', { count: role.permissionKeys.length })}
                </Badge>
              </div>
              {role.description && (
                <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                  {role.description}
                </p>
              )}
              <div className="mt-3 flex items-center gap-1.5 text-xs text-foreground/85">
                <Users className="h-3.5 w-3.5 text-muted-foreground" />
                <span>{t('adminExt.roleMatrix.activeEmployees', { count: role.activeEmployeeCount })}</span>
              </div>
            </button>
          )
        })}
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4 text-amber-400" />
              {t('adminExt.roleMatrix.matrixTitle', { count: filteredPermissions.length })}
            </CardTitle>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute start-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('adminExt.roleMatrix.searchPlaceholder')}
                className="h-8 w-56 ps-8 text-xs"
              />
            </div>
            <select
              value={selectedResource}
              onChange={(e) => setSelectedResource(e.target.value)}
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              {resources.map((res) => (
                <option key={res} value={res}>
                  {res === 'ALL' ? t('adminExt.roleMatrix.allResources') : res}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-[260px]">{t('adminExt.roleMatrix.colPermission')}</TableHead>
                <TableHead>{t('adminExt.roleMatrix.colSensitivity')}</TableHead>
                {visibleRoles.map((r) => (
                  <TableHead key={r.roleId} className="text-center">
                    <div className="text-xs font-semibold">{r.name}</div>
                    <div className="font-mono text-[10px] font-normal text-muted-foreground">
                      {r.roleKey}
                    </div>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredPermissions.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={2 + visibleRoles.length}
                    className="py-8 text-center text-muted-foreground"
                  >
                    {t('adminExt.roleMatrix.emptyPermissions')}
                  </TableCell>
                </TableRow>
              ) : (
                filteredPermissions.map((perm) => (
                  <TableRow key={perm.key}>
                    <TableCell>
                      <div className="font-medium text-foreground">{perm.displayName}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">{perm.key}</div>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          SENSITIVITY_BADGE[perm.sensitivity] ?? SENSITIVITY_BADGE.NORMAL
                        }`}
                      >
                        {t(`adminExt.roleMatrix.sensitivity.${perm.sensitivity}`, { defaultValue: perm.sensitivity })}
                      </span>
                    </TableCell>
                    {visibleRoles.map((r) => {
                      const has = rolePermLookup.get(r.roleKey)?.has(perm.key) ?? false
                      return (
                        <TableCell key={`${perm.key}-${r.roleKey}`} className="text-center">
                          {has ? (
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          ) : (
                            <span className="text-muted-foreground/40">—</span>
                          )}
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}

