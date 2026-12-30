/**
 * Security Audit Log Data Table Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/SecurityAuditLogTable
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  History,
  Search,
  User,
  Shield,
  FileCode,
  Calendar,
  Eye,
  X,
  Clock,
  ArrowRight,
  Filter,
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
import type { SecurityAuditLogEntity } from '../types/rbac.types'

interface SecurityAuditLogTableProps {
  logs: SecurityAuditLogEntity[]
  total?: number
  isLoading?: boolean
}

export function SecurityAuditLogTable({
  logs,
  total,
  isLoading = false,
}: SecurityAuditLogTableProps) {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState('')
  const [entityFilter, setEntityFilter] = useState<string>('all')
  const [selectedLog, setSelectedLog] = useState<SecurityAuditLogEntity | null>(null)

  const filtered = logs.filter((log) => {
    const matchesEntity =
      entityFilter === 'all' || log.targetEntityType.toUpperCase() === entityFilter.toUpperCase()

    const searchLower = search.toLowerCase()
    const matchesSearch =
      log.eventType.toLowerCase().includes(searchLower) ||
      log.targetEntityId.toLowerCase().includes(searchLower) ||
      (log.reason && log.reason.toLowerCase().includes(searchLower)) ||
      (log.actorName && log.actorName.toLowerCase().includes(searchLower)) ||
      (log.targetEmployeeName && log.targetEmployeeName.toLowerCase().includes(searchLower))

    return matchesEntity && matchesSearch
  })

  const getEventBadge = (eventType: string) => {
    if (eventType.includes('REVOKE') || eventType.includes('DENY') || eventType.includes('DELETE') || eventType.includes('DEACTIVAT')) {
      return (
        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20 font-mono">
          {eventType}
        </span>
      )
    }
    if (eventType.includes('CREATE') || eventType.includes('GRANT') || eventType.includes('ASSIGN') || eventType.includes('APPROV')) {
      return (
        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
          {eventType}
        </span>
      )
    }
    return (
      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-mono">
        {eventType}
      </span>
    )
  }

  const getTargetBadge = (type: string) => {
    switch (type) {
      case 'ROLE':
        return <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-500/10 text-blue-400">ROLE</span>
      case 'ASSIGNMENT':
        return <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-purple-500/10 text-purple-400">ASSIGNMENT</span>
      case 'OVERRIDE':
        return <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-rose-500/10 text-rose-400">OVERRIDE</span>
      case 'POLICY':
        return <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400">POLICY</span>
      case 'EMPLOYEE':
        return <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400">EMPLOYEE</span>
      default:
        return <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-secondary text-muted-foreground">{type}</span>
    }
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 flex-wrap">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder={t('security.audit.filterActor')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 border-border bg-card text-foreground placeholder:text-slate-500 focus:border-primary"
            />
          </div>

          <div className="flex items-center gap-1 bg-card border border-border p-0.5 rounded-lg text-xs">
            <button
              onClick={() => setEntityFilter('all')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                entityFilter === 'all'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('common.table.all')}
            </button>
            <button
              onClick={() => setEntityFilter('ROLE')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                entityFilter === 'ROLE'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.roles.colRole')}
            </button>
            <button
              onClick={() => setEntityFilter('ASSIGNMENT')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                entityFilter === 'ASSIGNMENT'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.assignments.title')}
            </button>
            <button
              onClick={() => setEntityFilter('OVERRIDE')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                entityFilter === 'OVERRIDE'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.overrides.title')}
            </button>
            <button
              onClick={() => setEntityFilter('POLICY')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                entityFilter === 'POLICY'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.approvalPolicies.title')}
            </button>
          </div>
        </div>

        {total !== undefined && (
          <span className="text-xs text-muted-foreground">
            {t('common.table.records')}: <strong className="text-foreground">{total.toLocaleString()}</strong>
          </span>
        )}
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader className="bg-card/60 border-b border-border">
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.audit.colTimestamp')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.audit.colActor')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.audit.colAction')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.audit.colResource')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.overrides.colReason')}</TableHead>
              <TableHead className="text-right text-muted-foreground font-semibold text-xs py-3 pr-4">{t('common.actions.actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12 text-muted-foreground text-sm">
                  {t('common.actions.loading')}
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12 text-muted-foreground text-sm">
                  {t('security.audit.noAuditLogs')}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((log) => (
                <TableRow
                  key={log.id}
                  className="border-b border-border/60 hover:bg-secondary/80 transition-colors"
                >
                  {/* Timestamp */}
                  <TableCell className="py-3 whitespace-nowrap">
                    <div className="text-xs text-foreground/85 font-medium">
                      {new Date(log.createdAt).toLocaleString(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US')}
                    </div>
                    <div className="text-[10px] text-muted-foreground font-mono">
                      Log #{log.id}
                    </div>
                  </TableCell>

                  {/* Actor */}
                  <TableCell className="py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-6 w-6 rounded-full bg-secondary border border-border flex items-center justify-center text-[10px] text-amber-400 font-bold">
                        {(log.actorName || 'S').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-foreground">
                          {log.actorName || 'System Service'}
                        </div>
                        {log.ipAddress && (
                          <div className="text-[10px] text-muted-foreground font-mono">
                            IP: {log.ipAddress}
                          </div>
                        )}
                      </div>
                    </div>
                  </TableCell>

                  {/* Event Type */}
                  <TableCell className="py-3">
                    {getEventBadge(log.eventType)}
                  </TableCell>

                  {/* Target Entity */}
                  <TableCell className="py-3">
                    <div className="flex items-center gap-1.5">
                      {getTargetBadge(log.targetEntityType)}
                      <code className="text-[11px] font-mono text-muted-foreground">
                        {log.targetEntityId.slice(0, 8)}...
                      </code>
                    </div>
                    {log.targetEmployeeName && (
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        Target: {log.targetEmployeeName}
                      </div>
                    )}
                  </TableCell>

                  {/* Reason */}
                  <TableCell className="py-3 max-w-xs">
                    <div className="text-xs text-foreground/85 truncate" title={log.reason || '—'}>
                      {log.reason || '—'}
                    </div>
                  </TableCell>

                  {/* Action / Payload */}
                  <TableCell className="text-right py-3 pr-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedLog(log)}
                      className="text-xs h-7 px-2.5 text-amber-400 hover:text-primary-text hover:bg-amber-500/10 gap-1.5"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Payload
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* JSON Payload Inspection Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-2xl p-6 space-y-4 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center">
                  <FileCode className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-foreground text-base">
                    Security Event Payload #{selectedLog.id}
                  </h3>
                  <div className="text-xs text-muted-foreground font-mono">
                    {selectedLog.eventType} on {selectedLog.targetEntityType} ({selectedLog.targetEntityId})
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedLog(null)}
                className="h-8 w-8 p-0 text-muted-foreground hover:text-white"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-1 text-xs">
              {/* Event metadata */}
              <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-card border border-border">
                <div>
                  <span className="text-muted-foreground">Actor: </span>
                  <span className="text-foreground font-medium">{selectedLog.actorName || 'System'}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Timestamp: </span>
                  <span className="text-foreground font-medium">
                    {new Date(selectedLog.createdAt).toISOString()}
                  </span>
                </div>
                {selectedLog.ipAddress && (
                  <div>
                    <span className="text-muted-foreground">IP Address: </span>
                    <span className="text-foreground font-mono">{selectedLog.ipAddress}</span>
                  </div>
                )}
                {selectedLog.reason && (
                  <div className="col-span-2">
                    <span className="text-muted-foreground">Documented Reason: </span>
                    <span className="text-amber-300 font-medium">{selectedLog.reason}</span>
                  </div>
                )}
              </div>

              {/* Old vs New Values */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                    Previous State (oldValues)
                  </span>
                  <pre className="p-3 rounded-lg bg-background border border-border text-[11px] font-mono text-foreground/85 overflow-x-auto max-h-60">
                    {selectedLog.oldValues
                      ? JSON.stringify(selectedLog.oldValues, null, 2)
                      : '// No prior state captured'}
                  </pre>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                    Applied State (newValues)
                  </span>
                  <pre className="p-3 rounded-lg bg-background border border-emerald-950/40 text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-60">
                    {selectedLog.newValues
                      ? JSON.stringify(selectedLog.newValues, null, 2)
                      : '// No state modification captured'}
                  </pre>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end pt-3 border-t border-border">
              <Button
                size="sm"
                onClick={() => setSelectedLog(null)}
                className="bg-primary hover:bg-primary-hover text-primary-foreground font-bold text-xs"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

