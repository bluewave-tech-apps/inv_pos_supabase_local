/**
 * Screens Management Table Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/ScreensManagementTable
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Monitor,
  Search,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle,
  XCircle,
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
import type { ScreenEntity, ModuleEntity } from '../types/rbac.types'

interface ScreensManagementTableProps {
  screens: ScreenEntity[]
  modules?: ModuleEntity[]
}

export function ScreensManagementTable({
  screens,
  modules = [],
}: ScreensManagementTableProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [selectedModuleId, setSelectedModuleId] = useState<number | 'all'>('all')

  const filtered = screens.filter((s) => {
    const matchesModule =
      selectedModuleId === 'all' || s.moduleId === selectedModuleId
    const matchesSearch =
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.key.toLowerCase().includes(search.toLowerCase()) ||
      s.routePath.toLowerCase().includes(search.toLowerCase()) ||
      s.requiredPermissionKey.toLowerCase().includes(search.toLowerCase())

    return matchesModule && matchesSearch
  })

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder={t('security.screens.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 border-border bg-card text-foreground placeholder:text-slate-500 focus:border-primary"
            />
          </div>

          <select
            value={selectedModuleId}
            onChange={(e) =>
              setSelectedModuleId(
                e.target.value === 'all' ? 'all' : Number(e.target.value)
              )
            }
            className="rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">{t('security.screens.allModules')}</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs text-muted-foreground font-mono">
          {t('security.screens.showingCount', { filtered: filtered.length, total: screens.length })}
        </div>
      </div>

      {/* Screens Table */}
      <div className="rounded-lg border border-border bg-card overflow-hidden shadow-xl">
        <Table>
          <TableHeader className="bg-card/80 border-b border-border">
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.screens.colScreenModule')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.screens.colRoutePath')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.screens.colRequiredPerm')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.screens.colNavMenu')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.screens.colStatus')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-28 text-center text-muted-foreground text-xs">
                  {t('security.screens.noMatch')}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((s) => (
                <TableRow
                  key={s.id}
                  className="border-border/60 hover:bg-secondary/80 transition-colors"
                >
                  <TableCell className="py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-7 w-7 items-center justify-center rounded bg-secondary text-amber-400 font-mono text-xs border border-border">
                        <Monitor className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <div className="font-bold text-foreground text-sm">{s.name}</div>
                        <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
                          <span>{s.key}</span>
                          {s.module && (
                            <span className="text-amber-400/80">&bull; {s.module.name}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell className="font-mono text-xs text-foreground/85">
                    <code className="bg-card px-2 py-0.5 rounded border border-border">
                      {s.routePath}
                    </code>
                  </TableCell>

                  <TableCell>
                    <div className="flex items-center gap-1.5 font-mono text-xs text-amber-400">
                      <KeyRound className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <span>{s.requiredPermissionKey}</span>
                    </div>
                  </TableCell>

                  <TableCell>
                    {s.isNavVisible ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                        <Eye className="h-3 w-3" />
                        {t('security.screens.visible')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <EyeOff className="h-3 w-3" />
                        {t('security.screens.hidden')}
                      </span>
                    )}
                  </TableCell>

                  <TableCell>
                    {s.isActive ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400 border border-emerald-500/20">
                        <CheckCircle className="h-3 w-3" />
                        {t('security.screens.active')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-400 border border-red-500/20">
                        <XCircle className="h-3 w-3" />
                        {t('security.screens.disabled')}
                      </span>
                    )}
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

