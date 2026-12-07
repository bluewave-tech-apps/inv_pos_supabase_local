/**
 * Roles Management Table Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/RolesManagementTable
 */

import React, { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import {
  Shield,
  Search,
  Lock,
  Copy,
  Users,
  ChevronRight,
  Plus,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { RoleEntity } from '../types/rbac.types'

interface RolesManagementTableProps {
  roles: RoleEntity[]
  onDuplicate?: (role: RoleEntity) => void
}

export function RolesManagementTable({ roles, onDuplicate }: RolesManagementTableProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<string>('all')

  const filtered = roles.filter((r) => {
    const matchesType = typeFilter === 'all' || r.roleType === typeFilter
    const matchesSearch =
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.key.toLowerCase().includes(search.toLowerCase()) ||
      (r.description && r.description.toLowerCase().includes(search.toLowerCase()))

    return matchesType && matchesSearch
  })

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 flex-wrap">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder={t('security.matrix.searchPermissions')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 border-border bg-card text-foreground placeholder:text-slate-500 focus:border-primary"
            />
          </div>

          <div className="flex items-center gap-1 bg-card border border-border p-0.5 rounded-lg text-xs">
            <button
              onClick={() => setTypeFilter('all')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                typeFilter === 'all'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('common.table.all')} ({roles.length})
            </button>
            <button
              onClick={() => setTypeFilter('SYSTEM')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                typeFilter === 'SYSTEM'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.roles.systemRole')} ({roles.filter((r) => r.roleType === 'SYSTEM').length})
            </button>
            <button
              onClick={() => setTypeFilter('BUSINESS')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                typeFilter === 'BUSINESS'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.roles.customRole')} ({roles.filter((r) => r.roleType === 'BUSINESS').length})
            </button>
          </div>
        </div>

        <Link to={'/settings/security/role-matrix' as any}>
          <Button className="bg-primary hover:bg-primary-hover text-primary-foreground font-semibold gap-1.5">
            <Shield className="h-4 w-4" />
            {t('security.permissionMatrixBtn')}
          </Button>
        </Link>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-border bg-card overflow-hidden shadow-xl">
        <Table>
          <TableHeader className="bg-card/80 border-b border-border">
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.roles.colRole')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.roles.colType')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.permissions.colDescription')}
              </TableHead>
              <TableHead className="text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.roles.colPermissions')}
              </TableHead>
              <TableHead className="text-center text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.roles.colUsers')}
              </TableHead>
              <TableHead className="text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('common.actions.actions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-28 text-center text-muted-foreground text-xs">
                  {t('security.roles.noRoles')}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((r) => (
                <TableRow
                  key={r.id}
                  className="border-border/60 hover:bg-secondary/80 transition-colors"
                >
                  <TableCell className="py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400 font-bold text-xs border border-amber-500/20">
                        <Shield className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-foreground text-sm">{r.name}</span>
                          {r.isSystemProtected && (
                            <span className="flex items-center gap-0.5 rounded bg-red-500/10 border border-red-500/20 px-1 py-0.2 text-[9px] text-red-400 font-bold">
                              <Lock className="h-2.5 w-2.5" />
                              LOCKED
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-amber-400/80">{r.key}</div>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell>
                    <span
                      className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold tracking-wider ${
                        r.roleType === 'SYSTEM'
                          ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
                          : 'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                      }`}
                    >
                      {r.roleType}
                    </span>
                  </TableCell>

                  <TableCell className="text-xs text-muted-foreground max-w-sm truncate">
                    {r.description || '—'}
                  </TableCell>

                  <TableCell className="text-center font-mono text-xs text-foreground">
                    <span className="rounded bg-secondary px-2 py-0.5 border border-border">
                      {r.permissions?.length || 0}
                    </span>
                  </TableCell>

                  <TableCell className="text-center font-mono text-xs text-foreground">
                    <span className="flex items-center justify-center gap-1 text-foreground/85">
                      <Users className="h-3 w-3 text-muted-foreground" />
                      {r.userCount || 0}
                    </span>
                  </TableCell>

                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      {onDuplicate && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onDuplicate(r)}
                          className="h-8 text-xs text-muted-foreground hover:text-white"
                          title="Clone Role"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                      )}

                      <Link to={`/settings/security/roles/${r.id}` as any}>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 text-xs text-foreground/85 hover:text-white hover:bg-secondary/80"
                        >
                          Details
                          <ChevronRight className="ml-1 h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

