/**
 * Role Assignments Management Table Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/RoleAssignmentsTable
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Shield,
  Search,
  Building,
  Warehouse,
  Globe,
  Calendar,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Ban,
  Clock,
  User,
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
import type { RoleAssignmentEntity, ScopeType, AssignmentStatus } from '../types/rbac.types'

interface RoleAssignmentsTableProps {
  assignments: RoleAssignmentEntity[]
  onRevoke?: (assignmentId: string, reason: string) => Promise<void>
  onNewAssignment?: () => void
  isLoading?: boolean
}

export function RoleAssignmentsTable({
  assignments,
  onRevoke,
  onNewAssignment,
  isLoading = false,
}: RoleAssignmentsTableProps) {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [scopeFilter, setScopeFilter] = useState<string>('all')

  // Revocation modal state
  const [revokingAssignment, setRevokingAssignment] = useState<RoleAssignmentEntity | null>(null)
  const [revokeReason, setRevokeReason] = useState('')
  const [isSubmittingRevoke, setIsSubmittingRevoke] = useState(false)
  const [revokeError, setRevokeError] = useState<string | null>(null)

  const filtered = assignments.filter((a) => {
    const matchesStatus =
      statusFilter === 'all' || a.status.toUpperCase() === statusFilter.toUpperCase()
    const matchesScope =
      scopeFilter === 'all' || a.scopeType.toUpperCase() === scopeFilter.toUpperCase()
    
    const searchLower = search.toLowerCase()
    const employeeName = a.employeeName || ''
    const roleName = a.roleName || ''
    const roleKey = a.roleKey || ''
    const scopes = a.scopes || []

    const matchesSearch =
      employeeName.toLowerCase().includes(searchLower) ||
      roleName.toLowerCase().includes(searchLower) ||
      roleKey.toLowerCase().includes(searchLower) ||
      scopes.some(
        (s) =>
          (s.branchName && s.branchName.toLowerCase().includes(searchLower)) ||
          (s.warehouseName && s.warehouseName.toLowerCase().includes(searchLower))
      )

    return matchesStatus && matchesScope && matchesSearch
  })

  const handleConfirmRevoke = async () => {
    if (!revokingAssignment || !onRevoke) return
    if (!revokeReason.trim()) {
      setRevokeError(t('security.assignments.revokeReasonRequired'))
      return
    }

    setIsSubmittingRevoke(true)
    setRevokeError(null)

    try {
      await onRevoke(revokingAssignment.id, revokeReason.trim())
      setRevokingAssignment(null)
      setRevokeReason('')
    } catch (err: any) {
      setRevokeError(err.message || 'Failed to revoke role assignment.')
    } finally {
      setIsSubmittingRevoke(false)
    }
  }

  const getScopeBadge = (scopeType: ScopeType) => {
    switch (scopeType) {
      case 'COMPANY':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-500/10 text-purple-400 border border-purple-500/20">
            <Globe className="h-3 w-3" />
            {t('security.assignments.companyScope')}
          </span>
        )
      case 'BRANCH':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <Building className="h-3 w-3" />
            {t('security.assignments.branchScope')}
          </span>
        )
      case 'WAREHOUSE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <Warehouse className="h-3 w-3" />
            {t('security.assignments.warehouseScope')}
          </span>
        )
      default:
        return null
    }
  }

  const getStatusBadge = (status: AssignmentStatus) => {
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
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">
            <XCircle className="h-3 w-3" />
            {t('security.assignments.revoked')}
          </span>
        )
      case 'EXPIRED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Clock className="h-3 w-3" />
            {t('security.assignments.expired')}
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
      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 flex-wrap">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder={t('security.assignments.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 border-border bg-card text-foreground placeholder:text-slate-500 focus:border-primary"
            />
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1 bg-card border border-border p-0.5 rounded-lg text-xs">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                statusFilter === 'all'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.assignments.allStatus')}
            </button>
            <button
              onClick={() => setStatusFilter('ACTIVE')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                statusFilter === 'ACTIVE'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('common.status.active')}
            </button>
            <button
              onClick={() => setStatusFilter('EXPIRED')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                statusFilter === 'EXPIRED'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.assignments.expired')}
            </button>
            <button
              onClick={() => setStatusFilter('REVOKED')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                statusFilter === 'REVOKED'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.assignments.revoked')}
            </button>
          </div>

          {/* Scope Filter */}
          <div className="flex items-center gap-1 bg-card border border-border p-0.5 rounded-lg text-xs">
            <button
              onClick={() => setScopeFilter('all')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                scopeFilter === 'all'
                  ? 'bg-slate-700 text-white font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.assignments.allScopes')}
            </button>
            <button
              onClick={() => setScopeFilter('COMPANY')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                scopeFilter === 'COMPANY'
                  ? 'bg-slate-700 text-white font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.assignments.company')}
            </button>
            <button
              onClick={() => setScopeFilter('BRANCH')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                scopeFilter === 'BRANCH'
                  ? 'bg-slate-700 text-white font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.assignments.branch')}
            </button>
            <button
              onClick={() => setScopeFilter('WAREHOUSE')}
              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                scopeFilter === 'WAREHOUSE'
                  ? 'bg-slate-700 text-white font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.assignments.warehouse')}
            </button>
          </div>
        </div>

        {onNewAssignment && (
          <Button
            onClick={onNewAssignment}
            className="bg-primary hover:bg-primary-hover text-primary-foreground font-bold gap-2 text-xs h-9"
          >
            <Shield className="h-3.5 w-3.5" />
            {t('security.assignments.assignScopedRole')}
          </Button>
        )}
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader className="bg-card/60 border-b border-border">
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.assignments.colEmployee')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.assignments.colRole')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.assignments.colScope')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.assignments.colTargets')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.assignments.colValidity')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.assignments.colStatus')}</TableHead>
              <TableHead className="text-right text-muted-foreground font-semibold text-xs py-3 pr-4">{t('security.assignments.colAction')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-12 text-muted-foreground text-sm">
                  {t('security.assignments.loading')}
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-12 text-muted-foreground text-sm">
                  {t('security.assignments.noAssignmentsMatch')}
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

                  {/* Role */}
                  <TableCell className="py-3.5">
                    <div className="font-medium text-sm text-amber-300">
                      {item.roleName || 'Unnamed Role'}
                    </div>
                    <code className="text-[11px] text-muted-foreground font-mono">
                      {item.roleKey || 'no-key'}
                    </code>
                  </TableCell>

                  {/* Operational Scope */}
                  <TableCell className="py-3.5">
                    {getScopeBadge(item.scopeType)}
                  </TableCell>

                  {/* Scope Targets */}
                  <TableCell className="py-3.5">
                    {item.scopeType === 'COMPANY' ? (
                      <span className="text-xs text-muted-foreground italic">{t('security.assignments.entireOrg')}</span>
                    ) : !item.scopes || item.scopes.length === 0 ? (
                      <span className="text-xs text-amber-500">{t('security.assignments.unspecifiedScope')}</span>
                    ) : (
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {item.scopes.map((s) => (
                          <span
                            key={s.id}
                            className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-secondary text-foreground/85 border border-border"
                          >
                            {s.scopeType === 'BRANCH' ? (
                              <Building className="h-2.5 w-2.5 text-blue-400" />
                            ) : (
                              <Warehouse className="h-2.5 w-2.5 text-cyan-400" />
                            )}
                            {s.branchName || s.warehouseName || 'Target'}
                          </span>
                        ))}
                      </div>
                    )}
                  </TableCell>

                  {/* Validity Period */}
                  <TableCell className="py-3.5">
                    <div className="text-xs text-foreground/85">
                      {t('security.assignments.from')}: {new Date(item.effectiveFrom).toLocaleDateString(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US')}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {t('security.assignments.to')}: {item.effectiveTo ? new Date(item.effectiveTo).toLocaleDateString(i18n.language.startsWith('ar') ? 'ar-EG' : 'en-US') : t('security.assignments.indefinite')}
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
                          setRevokingAssignment(item)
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
      {revokingAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-card border border-border rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-foreground text-base">{t('security.assignments.revokeTitle')}</h3>
                <p className="text-xs text-muted-foreground">
                  {t('security.assignments.revokeDesc')}
                </p>
              </div>
            </div>

            <div className="bg-card/60 p-3 rounded-lg border border-border text-xs space-y-1">
              <div>
                <span className="text-muted-foreground">{t('security.assignments.colEmployee')}: </span>
                <span className="text-foreground font-semibold">{revokingAssignment.employeeName}</span>
              </div>
              <div>
                <span className="text-muted-foreground">{t('security.assignments.colRole')}: </span>
                <span className="text-amber-400 font-semibold">{revokingAssignment.roleName}</span>
              </div>
              <div>
                <span className="text-muted-foreground">{t('security.assignments.colScope')}: </span>
                <span className="text-foreground/85 font-semibold">{revokingAssignment.scopeType}</span>
              </div>
            </div>

            {revokeError && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs">
                {revokeError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground/85">
                {t('security.assignments.reasonLabel')} <span className="text-rose-400">*</span>
              </label>
              <textarea
                rows={3}
                placeholder={t('security.assignments.revokeReasonPlaceholder')}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                className="w-full rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground placeholder:text-slate-500 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRevokingAssignment(null)}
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
                {isSubmittingRevoke ? t('security.assignments.revoking') : t('security.assignments.confirmRevoke')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
