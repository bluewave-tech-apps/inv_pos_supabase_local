/**
 * Modules Management Table Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/ModulesManagementTable
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Boxes,
  Search,
  Eye,
  EyeOff,
  CheckCircle,
  XCircle,
  Layers,
  ArrowUpDown,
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
import type { ModuleEntity } from '../types/rbac.types'

interface ModulesManagementTableProps {
  modules: ModuleEntity[]
  onToggleActive?: (moduleId: number, currentActive: boolean) => void
  onToggleNav?: (moduleId: number, currentNav: boolean) => void
}

export function ModulesManagementTable({
  modules,
  onToggleActive,
  onToggleNav,
}: ModulesManagementTableProps) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')

  const filtered = modules.filter(
    (m) =>
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.key.toLowerCase().includes(search.toLowerCase()) ||
      (m.description && m.description.toLowerCase().includes(search.toLowerCase()))
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder={t('security.modules.searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 border-border bg-card text-foreground placeholder:text-slate-500 focus:border-primary"
          />
        </div>

        <div className="text-xs text-muted-foreground font-mono">
          {t('security.modules.totalModules')} <strong className="text-foreground">{modules.length}</strong>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card overflow-hidden shadow-xl">
        <Table>
          <TableHeader className="bg-card/80 border-b border-border">
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider w-16">
                {t('security.modules.colOrder')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.modules.colKeyName')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.modules.colDescription')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.modules.colRoutePrefix')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.modules.colNavMenu')}
              </TableHead>
              <TableHead className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('security.modules.colStatus')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-28 text-center text-muted-foreground text-xs">
                  {t('security.modules.noMatch')}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((m) => (
                <TableRow
                  key={m.id}
                  className="border-border/60 hover:bg-secondary/80 transition-colors"
                >
                  <TableCell className="font-mono text-xs text-muted-foreground">{m.displayOrder}</TableCell>

                  <TableCell className="py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-7 w-7 items-center justify-center rounded bg-secondary text-amber-400 font-mono text-xs border border-border">
                        <Layers className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <div className="font-bold text-foreground text-sm">{m.name}</div>
                        <div className="font-mono text-[11px] text-amber-400/80">{m.key}</div>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                    {m.description || '—'}
                  </TableCell>

                  <TableCell className="font-mono text-xs text-foreground/85">
                    {m.routePrefix || '—'}
                  </TableCell>

                  <TableCell>
                    {m.isNavVisible ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                        <Eye className="h-3 w-3" />
                        {t('security.modules.visible')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <EyeOff className="h-3 w-3" />
                        {t('security.modules.hidden')}
                      </span>
                    )}
                  </TableCell>

                  <TableCell>
                    {m.isActive ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400 border border-emerald-500/20">
                        <CheckCircle className="h-3 w-3" />
                        {t('security.modules.active')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-400 border border-red-500/20">
                        <XCircle className="h-3 w-3" />
                        {t('security.modules.disabled')}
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

