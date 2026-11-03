/**
 * Permission Catalog Table Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/PermissionCatalogTable
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  KeyRound,
  Search,
  Shield,
  AlertTriangle,
  AlertOctagon,
  Layers,
  Filter,
} from 'lucide-react'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { PermissionCatalogItem } from '../api/permissions.server'
import type { ModuleEntity } from '../types/rbac.types'

interface PermissionCatalogTableProps {
  permissions: PermissionCatalogItem[]
  modules?: ModuleEntity[]
}

export function PermissionCatalogTable({
  permissions,
  modules = [],
}: PermissionCatalogTableProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [selectedModuleId, setSelectedModuleId] = useState<number | 'all'>('all')
  const [selectedSensitivity, setSelectedSensitivity] = useState<string>('all')

  const filtered = permissions.filter((p) => {
    const matchesModule =
      selectedModuleId === 'all' || p.moduleId === selectedModuleId
    const matchesSensitivity =
      selectedSensitivity === 'all' || p.sensitivity === selectedSensitivity
    const matchesSearch =
      p.displayName.toLowerCase().includes(search.toLowerCase()) ||
      p.key.toLowerCase().includes(search.toLowerCase()) ||
      (p.description && p.description.toLowerCase().includes(search.toLowerCase())) ||
      p.resource.toLowerCase().includes(search.toLowerCase()) ||
      p.action.toLowerCase().includes(search.toLowerCase())

    return matchesModule && matchesSensitivity && matchesSearch
  })

  const renderSensitivityBadge = (sensitivity: string) => {
    switch (sensitivity) {
      case 'CRITICAL':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-red-500/10 border border-red-500/30 px-2 py-0.5 text-[10px] font-bold text-red-400 tracking-wider">
            <AlertOctagon className="h-3 w-3" />
            {t('security.permissions.critical')}
          </span>
        )
      case 'SENSITIVE':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-orange-500/10 border border-orange-500/30 px-2 py-0.5 text-[10px] font-bold text-orange-400 tracking-wider">
            <AlertTriangle className="h-3 w-3" />
            {t('security.permissions.sensitive')}
          </span>
        )
      case 'ELEVATED':
        return (
          <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold text-amber-400 tracking-wider">
            <Shield className="h-3 w-3" />
            {t('security.permissions.elevated')}
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center rounded bg-slate-800 border border-slate-700 px-2 py-0.5 text-[10px] font-medium text-slate-300">
            {t('security.permissions.standard')}
          </span>
        )
    }
  }

  return (
    <div className="space-y-4">
      {/* Filters Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 flex-wrap">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input
              type="search"
              placeholder={t('security.permissions.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 border-slate-800 bg-[#111622] text-white placeholder:text-slate-500 focus:border-amber-400"
            />
          </div>

          <select
            value={selectedModuleId}
            onChange={(e) =>
              setSelectedModuleId(
                e.target.value === 'all' ? 'all' : Number(e.target.value)
              )
            }
            className="rounded-md border border-slate-800 bg-[#111622] px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
          >
            <option value="all">{t('security.permissions.allModules')}</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          <select
            value={selectedSensitivity}
            onChange={(e) => setSelectedSensitivity(e.target.value)}
            className="rounded-md border border-slate-800 bg-[#111622] px-3 py-2 text-xs text-white focus:border-amber-400 focus:outline-none"
          >
            <option value="all">{t('security.permissions.allSensitivities')}</option>
            <option value="STANDARD">{t('security.permissions.standard')}</option>
            <option value="ELEVATED">{t('security.permissions.elevated')}</option>
            <option value="SENSITIVE">{t('security.permissions.sensitive')}</option>
            <option value="CRITICAL">{t('security.permissions.critical')}</option>
          </select>
        </div>

        <div className="text-xs text-slate-400 font-mono">
          {t('security.permissions.showingCount', { filtered: filtered.length, total: permissions.length })}
        </div>
      </div>

      {/* Permissions Table */}
      <div className="rounded-lg border border-slate-800 bg-[#0f1420] overflow-hidden shadow-xl">
        <Table>
          <TableHeader className="bg-slate-900/80 border-b border-slate-800">
            <TableRow className="border-slate-800 hover:bg-transparent">
              <TableHead className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                {t('security.permissions.colKeyLabel')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                {t('security.permissions.colModule')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                {t('security.permissions.colResourceAction')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                {t('security.permissions.colSensitivity')}
              </TableHead>
              <TableHead className="text-center text-xs font-semibold text-slate-400 uppercase tracking-wider">
                {t('security.permissions.colRoleGrants')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-28 text-center text-slate-500 text-xs">
                  {t('security.permissions.noMatch')}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((p) => (
                <TableRow
                  key={p.id}
                  className="border-slate-800/60 hover:bg-slate-900/50 transition-colors"
                >
                  <TableCell className="py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-7 w-7 items-center justify-center rounded bg-slate-800 text-amber-400 font-mono text-xs border border-slate-700">
                        <KeyRound className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <div className="font-bold text-white text-sm">{p.displayName}</div>
                        <div className="font-mono text-[11px] text-amber-400/90">{p.key}</div>
                        {p.description && (
                          <div className="text-[11px] text-slate-400 mt-0.5">{p.description}</div>
                        )}
                      </div>
                    </div>
                  </TableCell>

                  <TableCell className="text-xs text-slate-300">
                    <span className="font-medium text-white">{p.module?.name || '—'}</span>
                    <div className="font-mono text-[10px] text-slate-500">{p.module?.key}</div>
                  </TableCell>

                  <TableCell>
                    <div className="flex items-center gap-1 font-mono text-xs">
                      <span className="text-slate-300">{p.resource}</span>
                      <span className="text-slate-500">:</span>
                      <span className="text-amber-400 font-bold">{p.action}</span>
                    </div>
                  </TableCell>

                  <TableCell>{renderSensitivityBadge(p.sensitivity)}</TableCell>

                  <TableCell className="text-center font-mono text-xs text-slate-300">
                    <span className="rounded bg-slate-800 px-2 py-0.5 border border-slate-700">
                      {t('security.permissions.rolesCount', { count: p.roleCount })}
                    </span>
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

