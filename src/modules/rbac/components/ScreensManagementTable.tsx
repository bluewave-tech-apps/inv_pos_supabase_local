/**
 * Screens Management Table Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/ScreensManagementTable
 */

import React, { useState } from 'react'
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
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input
              type="search"
              placeholder="Search screens by name, route, or required permission..."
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
            <option value="all">All Modules</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs text-slate-400 font-mono">
          Showing <strong className="text-white">{filtered.length}</strong> of{' '}
          <strong className="text-white">{screens.length}</strong> screens
        </div>
      </div>

      {/* Screens Table */}
      <div className="rounded-lg border border-slate-800 bg-[#0f1420] overflow-hidden shadow-xl">
        <Table>
          <TableHeader className="bg-slate-900/80 border-b border-slate-800">
            <TableRow className="border-slate-800 hover:bg-transparent">
              <TableHead className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Screen & Module
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Route Path
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Required Permission Key
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Nav Menu
              </TableHead>
              <TableHead className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Status
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-28 text-center text-slate-500 text-xs">
                  No registered screens match your filter.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((s) => (
                <TableRow
                  key={s.id}
                  className="border-slate-800/60 hover:bg-slate-900/50 transition-colors"
                >
                  <TableCell className="py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-7 w-7 items-center justify-center rounded bg-slate-800 text-amber-400 font-mono text-xs border border-slate-700">
                        <Monitor className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <div className="font-bold text-white text-sm">{s.name}</div>
                        <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
                          <span>{s.key}</span>
                          {s.module && (
                            <span className="text-amber-400/80">&bull; {s.module.name}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell className="font-mono text-xs text-slate-300">
                    <code className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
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
                        Visible
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <EyeOff className="h-3 w-3" />
                        Hidden
                      </span>
                    )}
                  </TableCell>

                  <TableCell>
                    {s.isActive ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400 border border-emerald-500/20">
                        <CheckCircle className="h-3 w-3" />
                        Active
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-400 border border-red-500/20">
                        <XCircle className="h-3 w-3" />
                        Disabled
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

