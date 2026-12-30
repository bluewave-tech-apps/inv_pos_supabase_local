/**
 * Approval Policies Management Table Component
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/components/ApprovalPoliciesTable
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  FileCheck2,
  Search,
  Building,
  Warehouse,
  Globe,
  DollarSign,
  ShieldAlert,
  ShieldCheck,
  CheckCircle,
  XCircle,
  Plus,
  Lock,
  Layers,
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
import type { ApprovalPolicyEntity } from '../types/rbac.types'
import { standardDocumentTypes } from '../schemas/approval.schema'

interface ApprovalPoliciesTableProps {
  policies: ApprovalPolicyEntity[]
  onToggleStatus?: (policyId: string, isActive: boolean) => Promise<void>
  onNewPolicy?: () => void
  isLoading?: boolean
}

export function ApprovalPoliciesTable({
  policies,
  onToggleStatus,
  onNewPolicy,
  isLoading = false,
}: ApprovalPoliciesTableProps) {
  const { t, i18n } = useTranslation()
  const [search, setSearch] = useState('')
  const [docTypeFilter, setDocTypeFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const filtered = policies.filter((p) => {
    const matchesDocType = docTypeFilter === 'all' || p.documentType === docTypeFilter
    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'active' && p.isActive) ||
      (statusFilter === 'inactive' && !p.isActive)

    const searchLower = search.toLowerCase()
    const matchesSearch =
      p.name.toLowerCase().includes(searchLower) ||
      p.documentType.toLowerCase().includes(searchLower) ||
      p.requiredPermissionKey.toLowerCase().includes(searchLower) ||
      (p.description && p.description.toLowerCase().includes(searchLower))

    return matchesDocType && matchesStatus && matchesSearch
  })

  const handleToggle = async (policy: ApprovalPolicyEntity) => {
    if (!onToggleStatus) return
    setTogglingId(policy.id)
    try {
      await onToggleStatus(policy.id, !policy.isActive)
    } finally {
      setTogglingId(null)
    }
  }

  const formatThreshold = (p: ApprovalPolicyEntity) => {
    const parts: string[] = []
    if (p.minAmount !== null && p.minAmount !== undefined || p.maxAmount !== null && p.maxAmount !== undefined) {
      const min = p.minAmount !== null && p.minAmount !== undefined ? `$${p.minAmount.toLocaleString()}` : '$0'
      const max = p.maxAmount !== null && p.maxAmount !== undefined ? `$${p.maxAmount.toLocaleString()}` : '∞'
      parts.push(`${t('security.approvalPolicies.amount')}: ${min} - ${max}`)
    }
    if (p.minQuantity !== null && p.minQuantity !== undefined || p.maxQuantity !== null && p.maxQuantity !== undefined) {
      const minQ = p.minQuantity !== null && p.minQuantity !== undefined ? p.minQuantity : 0
      const maxQ = p.maxQuantity !== null && p.maxQuantity !== undefined ? p.maxQuantity : '∞'
      parts.push(`${t('security.approvalPolicies.qty')}: ${minQ} - ${maxQ}`)
    }

    if (parts.length === 0) return t('security.approvalPolicies.noThreshold')
    return parts.join(' | ')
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
              placeholder={t('security.approvalPolicies.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 border-border bg-card text-foreground placeholder:text-slate-500 focus:border-primary"
            />
          </div>

          {/* Doc Type Filter */}
          <select
            value={docTypeFilter}
            onChange={(e) => setDocTypeFilter(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary"
          >
            <option value="all">{t('security.approvalPolicies.allDocTypes')}</option>
            {standardDocumentTypes.map((dt) => (
              <option key={dt.value} value={dt.value}>
                {dt.label}
              </option>
            ))}
          </select>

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
              {t('security.approvalPolicies.allStatus')}
            </button>
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                statusFilter === 'active'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.approvalPolicies.active')}
            </button>
            <button
              onClick={() => setStatusFilter('inactive')}
              className={`px-3 py-1 rounded font-medium transition-colors ${
                statusFilter === 'inactive'
                  ? 'bg-primary text-primary-foreground font-bold'
                  : 'text-muted-foreground hover:text-white'
              }`}
            >
              {t('security.approvalPolicies.inactive')}
            </button>
          </div>
        </div>

        {onNewPolicy && (
          <Button
            onClick={onNewPolicy}
            className="bg-primary hover:bg-primary-hover text-primary-foreground font-bold gap-2 text-xs h-9"
          >
            <Plus className="h-3.5 w-3.5" />
            {t('security.approvalPolicies.newPolicy')}
          </Button>
        )}
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <Table>
          <TableHeader className="bg-card/60 border-b border-border">
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.approvalPolicies.colPolicyDoc')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.approvalPolicies.colThresholdCriteria')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.approvalPolicies.colScopeTarget')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.approvalPolicies.colRequiredPermission')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.approvalPolicies.colSegregation')}</TableHead>
              <TableHead className="text-muted-foreground font-semibold text-xs py-3">{t('security.approvalPolicies.colLevel')}</TableHead>
              <TableHead className="text-right text-muted-foreground font-semibold text-xs py-3 pr-4">{t('security.approvalPolicies.colStatusAction')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-12 text-muted-foreground text-sm">
                  {t('security.approvalPolicies.loading')}
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-12 text-muted-foreground text-sm">
                  {t('security.approvalPolicies.noMatch')}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((item) => (
                <TableRow
                  key={item.id}
                  className="border-b border-border/60 hover:bg-secondary/80 transition-colors"
                >
                  {/* Name & Doc Type */}
                  <TableCell className="py-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="h-8 w-8 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center">
                        <FileCheck2 className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="font-semibold text-sm text-foreground">{item.name}</div>
                        <div className="text-xs text-amber-400/90 font-mono">
                          {item.documentType}
                        </div>
                      </div>
                    </div>
                  </TableCell>

                  {/* Threshold Criteria */}
                  <TableCell className="py-3.5">
                    <div className="text-xs text-foreground/85 font-medium">
                      {formatThreshold(item)}
                    </div>
                  </TableCell>

                  {/* Scope Target */}
                  <TableCell className="py-3.5">
                    {item.branchName ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                        <Building className="h-2.5 w-2.5" />
                        {item.branchName}
                      </span>
                    ) : item.warehouseName ? (
                      <span className="inline-flex items-center gap-1 text-[11px] text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                        <Warehouse className="h-2.5 w-2.5" />
                        {item.warehouseName}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/20">
                        <Globe className="h-2.5 w-2.5" />
                        {t('security.approvalPolicies.allFacilities')}
                      </span>
                    )}
                  </TableCell>

                  {/* Required Permission */}
                  <TableCell className="py-3.5">
                    <code className="text-xs font-mono font-bold text-amber-300">
                      {item.requiredPermissionKey}
                    </code>
                  </TableCell>

                  {/* Segregation of Duties */}
                  <TableCell className="py-3.5">
                    {item.allowSelfApproval ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                        <ShieldAlert className="h-3 w-3" />
                        {t('security.approvalPolicies.selfApprovalAllowed')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                        <ShieldCheck className="h-3 w-3" />
                        {t('security.approvalPolicies.antiSelfEnforced')}
                      </span>
                    )}
                  </TableCell>

                  {/* Level */}
                  <TableCell className="py-3.5">
                    <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded bg-secondary text-foreground/85">
                      <Layers className="h-3 w-3 text-muted-foreground" />
                      {t('security.approvalPolicies.levelPrefix')} {item.approvalLevel}
                    </span>
                  </TableCell>

                  {/* Actions / Status */}
                  <TableCell className="text-right py-3.5 pr-4">
                    {onToggleStatus ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={togglingId === item.id}
                        onClick={() => handleToggle(item)}
                        className={`text-xs h-7 px-2.5 gap-1.5 font-bold ${
                          item.isActive
                            ? 'text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10'
                            : 'text-muted-foreground hover:text-slate-300 hover:bg-secondary/80'
                        }`}
                      >
                        {item.isActive ? (
                          <>
                            <CheckCircle className="h-3.5 w-3.5" />
                            {t('security.approvalPolicies.active')}
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5" />
                            {t('security.approvalPolicies.inactive')}
                          </>
                        )}
                      </Button>
                    ) : item.isActive ? (
                      <span className="text-xs text-emerald-400 font-bold">{t('security.approvalPolicies.active')}</span>
                    ) : (
                      <span className="text-xs text-muted-foreground font-medium">{t('security.approvalPolicies.inactive')}</span>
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

