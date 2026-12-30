/**
 * User Permission Overrides Table Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/PermissionOverridesTable
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ShieldAlert,
  ShieldCheck,
  Search,
  Building,
  Warehouse,
  Globe,
  Ban,
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Plus,
  Info,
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
import type {
  PermissionOverrideEntity,
  OverrideEffect,
  OverrideStatus,
} from '../types/rbac.types'

interface PermissionOverridesTableProps {
  overrides: PermissionOverrideEntity[]
  onRevoke?: (overrideId: string, reason: string) => Promise<void>
  onNewOverride?: () => void
  isLoading?: boolean
}

export function PermissionOverridesTable({
  overrides,
  onRevoke,
  onNewOverride,
  isLoading = false,
}: PermissionOverridesTableProps) {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState('')
  const [effectFilter, setEffectFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')

  // Revocation dialog state
  const [revokingOverride, setRevokingOverride] = useState<PermissionOverrideEntity | null>(null)
  const [revokeReason, setRevokeReason] = useState('')
  const [isSubmittingRevoke, setIsSubmittingRevoke] = useState(false)
  const [revokeError, setRevokeError] = useState<string | null>(null)

  const filtered = overrides.filter((o) => {
    const matchesEffect =
      effectFilter === 'all' || o.effect.toUpperCase() === effectFilter.toUpperCase()
    const matchesStatus =
      statusFilter === 'all' || o.status.toUpperCase() === statusFilter.toUpperCase()

    const searchLower = search.toLowerCase()
    const employeeName = o.employeeName || ''
    const permissionKey = o.permissionKey || ''
    const reason = o.reason || ''
    const target = o.branchName || o.warehouseName || ''

    const matchesSearch =
      employeeName.toLowerCase().includes(searchLower) ||
      permissionKey.toLowerCase().includes(searchLower) ||
      reason.toLowerCase().includes(searchLower) ||
      target.toLowerCase().includes(searchLower)

    return matchesEffect && matchesStatus && matchesSearch
  })

  const handleConfirmRevoke = async () => {
    if (!revokingOverride || !onRevoke) return
    if (!revokeReason.trim()) {
      setRevokeError(t('security.assignments.revokeReasonRequired'))
      return
    }

    setIsSubmittingRevoke(true)
    setRevokeError(null)

    try {
      await onRevoke(revokingOverride.id, revokeReason.trim())
      setRevokingOverride(null)
      setRevokeReason('')
    } catch (err: any) {
      setRevokeError(err.message || 'Failed to revoke override.')
    } finally {
      setIsSubmittingRevoke(false)
    }
  }

  const getEffectBadge = (effect: OverrideEffect) => {
    if (effect === 'DENY') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-black bg-rose-500/15 text-rose-400 border border-rose-500/30">
          <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
          {t('security.overrides.explicitDeny')}
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
        {t('security.overrides.grantOverride')}
      </span>
    )
  }

  const getStatusBadge = (status: OverrideStatus) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <CheckCircle className="h-3 w-3" />
            {t('common.status.active')}
          </span>
        )
      case 'REVOKED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold bg-secondary text-muted-foreground border border-border">
            <XCircle className="h-3 w-3" />
            {t('security.overrides.revoked')}
          </span>
        )
      case 'EXPIRED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Clock className="h-3 w-3" />
            {t('security.overrides.expired')}
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-secondary text-muted-foreground">
            {status}
          </span>
        )
    }
  }

  return (
    <div className="space-y-4">
      {/* Informational Callout */}
      <div className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300/90">
        <Info className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
        <div>
          <span className="font-bold text-amber-400">{t('security.overrides.precedenceTitle')} </span>
          {t('security.overrides.precedenceDesc')}
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 flex-wrap">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder={t('security.overrides.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 border-border bg-card text-foreground placeholder:text-slate-500 focus:border-primary"
            />
          </div>

          {/* Effect Filter */}
          <div className="flex items-center gap-1 bg-card border border-border p-0.5 rounded-lg text-xs">
            <button
              onClick={() => setEffectFilter('all')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                effectFilter === 'all'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.overrides.allEffects')}
            </button>
            <button
              onClick={() => setEffectFilter('DENY')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                effectFilter === 'DENY'
                  ? 'bg-rose-600 text-white font-bold'
                  : 'text-muted-foreground hover:text-rose-300'
              }`}
            >
              {t('security.overrides.deny')}
            </button>
            <button
              onClick={() => setEffectFilter('GRANT')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                effectFilter === 'GRANT'
                  ? 'bg-emerald-600 text-white font-bold'
                  : 'text-muted-foreground hover:text-emerald-300'
              }`}
            >
              {t('security.overrides.grant')}
            </button>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1 bg-card border border-border p-0.5 rounded-lg text-xs">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                statusFilter === 'all'
                  ? 'bg-slate-700 text-white font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.overrides.allStatus')}
            </button>
            <button
              onClick={() => setStatusFilter('ACTIVE')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                statusFilter === 'ACTIVE'
                  ? 'bg-slate-700 text-white font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('common.status.active')}
            </button>
            <button
              onClick={() => setStatusFilter('EXPIRED')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                statusFilter === 'EXPIRED'
                  ? 'bg-slate-700 text-white font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.overrides.expired')}
            </button>
            <button
              onClick={() => setStatusFilter('REVOKED')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                statusFilter === 'REVOKED'
                  ? 'bg-slate-700 text-white font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.overrides.revoked')}
            </button>
          </div>
        </div>

        {onNewOverride && (
          <Button
            onClick={onNewOverride}
            className="bg-primary hover:bg-primary-hover text-primary-foreground font-bold gap-2 text-xs h-9"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('security.overrides.addOverride')}
          </Button>
        )}
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader className="bg-card/60 border-b border-border">
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.overrides.colEmployee')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.overrides.colEffect')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.overrides.colTargetPerm')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.overrides.colScopeTarget')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.overrides.colReason')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.overrides.colValidity')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.overrides.colStatus')}</TableHead>
              <TableHead className="text-right text-muted-foreground font-semibold text-xs py-3 pr-4">{t('security.overrides.colAction')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-12 text-muted-foreground text-sm">
                  {t('security.overrides.loading')}
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-12 text-muted-foreground text-sm">
                  {t('security.overrides.noMatch')}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((item) => (
                <TableRow
                  key={item.id}
                  className="border-b border-border/60 hover:bg-secondary/80 transition-colors"
                >
                  {/* Employee */}
                  <TableCell className="py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center text-xs font-bold text-amber-400 border border-border">
                        {(item.employeeName || 'U').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-semibold text-sm text-foreground">
                          {item.employeeName || 'Unknown Employee'}
                        </div>
                        <div className="text-xs text-muted-foreground">ID: {item.employeeId}</div>
                      </div>
                    </div>
                  </TableCell>

                  {/* Effect */}
                  <TableCell className="py-3.5">
                    {getEffectBadge(item.effect)}
                  </TableCell>

                  {/* Permission */}
                  <TableCell className="py-3.5">
                    <code className="text-xs font-mono font-bold text-amber-300">
                      {item.permissionKey}
                    </code>
                  </TableCell>

                  {/* Scope Target */}
                  <TableCell className="py-3.5">
                    {item.scopeType === 'COMPANY' || !item.scopeType ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/20">
                        <Globe className="h-2.5 w-2.5" />
                        {t('security.overrides.company')}
                      </span>
                    ) : item.scopeType === 'BRANCH' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                        <Building className="h-2.5 w-2.5" />
                        {item.branchName || `Branch #${item.branchId}`}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                        <Warehouse className="h-2.5 w-2.5" />
                        {item.warehouseName || `Warehouse #${item.warehouseId}`}
                      </span>
                    )}
                  </TableCell>

                  {/* Reason */}
                  <TableCell className="py-3.5 max-w-xs">
                    <div className="text-xs text-foreground/85 truncate" title={item.reason}>
                      {item.reason}
                    </div>
                    {item.createdByName && (
                      <div className="text-[11px] text-muted-foreground">
                        {t('security.overrides.by')}: {item.createdByName}
                      </div>
                    )}
                  </TableCell>

                  {/* Validity */}
                  <TableCell className="py-3.5 whitespace-nowrap">
                    <div className="text-xs text-foreground/85">
                      {new Date(item.effectiveFrom).toLocaleDateString(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US')}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {item.effectiveTo
                        ? `${t('security.overrides.until')}: ${new Date(item.effectiveTo).toLocaleDateString(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US')}`
                        : t('security.overrides.indefinite')}
                    </div>
                  </TableCell>

                  {/* Status */}
                  <TableCell className="py-3.5">
                    {getStatusBadge(item.status)}
                  </TableCell>

                  {/* Actions */}
                  <TableCell className="text-right py-3.5 pr-4">
                    {item.status === 'ACTIVE' && onRevoke ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setRevokingOverride(item)
                          setRevokeReason('')
                          setRevokeError(null)
                        }}
                        className="text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 h-8 gap-1.5"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        {t('security.assignments.revoke')}
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-600">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Revocation Confirmation Dialog */}
      {revokingOverride && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-foreground text-base">{t('security.overrides.revokeTitle')}</h3>
                <p className="text-xs text-muted-foreground">
                  {t('security.overrides.revokeDesc')}
                </p>
              </div>
            </div>

            <div className="bg-card/60 p-3 rounded-lg border border-border text-xs space-y-1">
              <div>
                <span className="text-muted-foreground">{t('security.overrides.colEmployee')}: </span>
                <span className="text-foreground font-semibold">{revokingOverride.employeeName}</span>
              </div>
              <div>
                <span className="text-muted-foreground">{t('security.overrides.colTargetPerm')}: </span>
                <span className="text-amber-400 font-mono font-semibold">
                  {revokingOverride.permissionKey}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">{t('security.overrides.colEffect')}: </span>
                <span
                  className={
                    revokingOverride.effect === 'DENY'
                      ? 'text-rose-400 font-bold'
                      : 'text-emerald-400 font-bold'
                  }
                >
                  {revokingOverride.effect}
                </span>
              </div>
            </div>

            {revokeError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {revokeError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground/85">
                {t('security.overrides.reasonLabel')} <span className="text-rose-400">*</span>
              </label>
              <textarea
                rows={3}
                placeholder={t('security.overrides.reasonPlaceholder')}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                className="w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground placeholder:text-slate-500 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRevokingOverride(null)}
                disabled={isSubmittingRevoke}
                className="border-border bg-transparent text-foreground/85 hover:bg-secondary/80 text-xs"
              >
                {t('common.actions.cancel')}
              </Button>
              <Button
                size="sm"
                onClick={handleConfirmRevoke}
                disabled={isSubmittingRevoke || !revokeReason.trim()}
                className="bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs gap-1.5"
              >
                {isSubmittingRevoke ? t('security.overrides.revoking') : t('security.overrides.confirmRevoke')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

