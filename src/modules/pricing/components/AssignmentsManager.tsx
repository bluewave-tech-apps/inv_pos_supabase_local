/**
 * Scope Assignments Manager Component
 * Feature: 012-price-list-engine
 * @module modules/pricing/components/AssignmentsManager
 */

import React, { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  GitBranch,
  Plus,
  ShieldCheck,
  Calendar,
  AlertTriangle,
  Building,
  User,
  Users,
  Store,
  Terminal,
  Globe,
  Trash2,
  Info,
  Loader2,
} from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Label } from '@/components/ui/label'
import { AssignmentConflictDialog } from './AssignmentConflictDialog'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { listAssignmentTargetsServerFn } from '../api/assignments.api'
import type {
  PriceListAssignmentDTO,
  PriceListDTO,
  ScopeType,
} from '../types/pricing.types'
import type { CheckAssignmentConflictResult } from '../schemas/assignment.schema'

interface AssignmentsManagerProps {
  assignments: PriceListAssignmentDTO[]
  priceLists: PriceListDTO[]
  isLoading?: boolean
  companyId: string
  onCreateAssignment: (data: {
    priceListId: string
    scopeType: ScopeType
    targetId?: string | null
    priority: number
    validFrom: string
    validTo?: string | null
  }) => Promise<void>
  onDeactivateAssignment: (id: string) => Promise<void>
  onCheckConflict: (data: {
    scopeType: ScopeType
    targetId?: string | null
    priority: number
    validFrom: string
    validTo?: string | null
  }) => Promise<CheckAssignmentConflictResult>
}

const SCOPE_OPTIONS: ComboboxOption[] = [
  {
    value: 'CUSTOMER',
    label: 'Customer',
    subLabel: 'Specific B2B or VIP customer account',
    badge: 'Rank 700',
    keywords: ['customer', '700'],
  },
  {
    value: 'CUSTOMER_GROUP',
    label: 'Customer Group',
    subLabel: 'Tiered pricing segment or wholesale group',
    badge: 'Rank 600',
    keywords: ['group', 'segment', '600'],
  },
  {
    value: 'POS_TERMINAL',
    label: 'POS Terminal',
    subLabel: 'Specific cash register or counter device',
    badge: 'Rank 500',
    keywords: ['pos', 'terminal', '500'],
  },
  {
    value: 'STORE',
    label: 'Store',
    subLabel: 'Retail storefront or outlet',
    badge: 'Rank 400',
    keywords: ['store', 'outlet', '400'],
  },
  {
    value: 'BRANCH',
    label: 'Branch',
    subLabel: 'Regional operating branch',
    badge: 'Rank 300',
    keywords: ['branch', '300'],
  },
  {
    value: 'SALES_CHANNEL',
    label: 'Sales Channel',
    subLabel: 'Omnichannel / ecommerce / marketplace channel',
    badge: 'Rank 200',
    keywords: ['channel', 'sales', '200'],
  },
  {
    value: 'COMPANY',
    label: 'Company Universal',
    subLabel: 'Enterprise-wide fallback price list',
    badge: 'Rank 100',
    keywords: ['company', 'universal', 'default', '100'],
  },
]

const SCOPE_TARGET_LABELS: Record<ScopeType, string> = {
  CUSTOMER: 'Customer',
  CUSTOMER_GROUP: 'Customer Group',
  POS_TERMINAL: 'POS Terminal',
  STORE: 'Store',
  BRANCH: 'Branch',
  SALES_CHANNEL: 'Sales Channel',
  COMPANY: 'Company',
}

function getDefaultLocalDateTime(): string {
  const now = new Date()
  const offset = now.getTimezoneOffset() * 60000
  return new Date(now.getTime() - offset).toISOString().slice(0, 16)
}

export function AssignmentsManager({
  assignments,
  priceLists,
  isLoading,
  companyId,
  onCreateAssignment,
  onDeactivateAssignment,
  onCheckConflict,
}: AssignmentsManagerProps) {
  const { t } = useTranslation('pricing')
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [conflictData, setConflictData] = useState<CheckAssignmentConflictResult | null>(null)
  const [deactivateTarget, setDeactivateTarget] = useState<PriceListAssignmentDTO | null>(null)
  const [isDeactivating, setIsDeactivating] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Form state
  const [priceListId, setPriceListId] = useState('')
  const [scopeType, setScopeType] = useState<ScopeType>('CUSTOMER')
  const [targetId, setTargetId] = useState('')
  const [priority, setPriority] = useState(1)
  const [validFrom, setValidFrom] = useState(getDefaultLocalDateTime)
  const [validTo, setValidTo] = useState('')

  const activePriceLists = useMemo(
    () => priceLists.filter((pl) => pl.status === 'ACTIVE' && !pl.archivedAt),
    [priceLists],
  )

  // Keep priceListId synchronized when dialog opens or activePriceLists finishes loading
  useEffect(() => {
    if (isCreateOpen) {
      setFormError(null)
      setValidFrom(getDefaultLocalDateTime())
      if (!priceListId && activePriceLists.length > 0) {
        setPriceListId(activePriceLists[0].id)
      }
    } else {
      setTargetId('')
      setPriority(1)
      setValidTo('')
      setFormError(null)
    }
  }, [isCreateOpen, activePriceLists, priceListId])

  const priceListOptions: ComboboxOption[] = useMemo(
    () =>
      activePriceLists.map((pl) => ({
        value: pl.id,
        label: pl.name,
        subLabel: `${pl.type} • ${pl.status}`,
        badge: pl.code,
        keywords: [pl.code, pl.name, pl.type],
      })),
    [activePriceLists],
  )

  const { data: targetOptions = [], isLoading: isLoadingTargets } = useQuery({
    queryKey: ['pricing-assignment-targets', companyId, scopeType],
    queryFn: () =>
      listAssignmentTargetsServerFn({
        data: {
          companyId,
          scopeType,
        },
      }),
    enabled: isCreateOpen && scopeType !== 'COMPANY',
    staleTime: 60_000,
  })

  const getScopeIcon = (scope: ScopeType) => {
    switch (scope) {
      case 'CUSTOMER':
        return <User className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
      case 'CUSTOMER_GROUP':
        return <Users className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
      case 'POS_TERMINAL':
        return <Terminal className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
      case 'STORE':
        return <Store className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
      case 'BRANCH':
        return <Building className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
      case 'SALES_CHANNEL':
        return <Globe className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
      case 'COMPANY':
        return <ShieldCheck className="h-3.5 w-3.5 text-muted-foreground" />
    }
  }

  const handleScopeChange = (val: string) => {
    if (!val) return
    setScopeType(val as ScopeType)
    setTargetId('')
    setFormError(null)
  }

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (!priceListId) {
      setFormError('Please select a price list.')
      return
    }
    if (scopeType !== 'COMPANY' && !targetId.trim()) {
      setFormError(`Please select a target ${SCOPE_TARGET_LABELS[scopeType].toLowerCase()}.`)
      return
    }
    if (!validFrom) {
      setFormError('Please specify a valid start date/time.')
      return
    }

    const fromDate = new Date(validFrom)
    const toDate = validTo.trim() ? new Date(validTo) : null
    if (toDate && toDate.getTime() < fromDate.getTime()) {
      setFormError('Valid To must be later than or equal to Valid From.')
      return
    }

    const fromIso = fromDate.toISOString()
    const toIso = toDate ? toDate.toISOString() : null
    const finalTargetId = scopeType === 'COMPANY' ? null : targetId.trim()

    setIsSubmitting(true)
    try {
      const checkRes = await onCheckConflict({
        scopeType,
        targetId: finalTargetId,
        priority: Number(priority),
        validFrom: fromIso,
        validTo: toIso,
      })

      if (checkRes.hasConflict) {
        setConflictData(checkRes)
        setIsSubmitting(false)
        return
      }

      await onCreateAssignment({
        priceListId,
        scopeType,
        targetId: finalTargetId,
        priority: Number(priority),
        validFrom: fromIso,
        validTo: toIso,
      })

      toast.success('Scope assignment created successfully.')
      setIsCreateOpen(false)
    } catch (err: any) {
      setFormError(err.message || 'Failed to create assignment')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleConfirmDeactivate = async () => {
    if (!deactivateTarget) return
    setIsDeactivating(true)
    try {
      await onDeactivateAssignment(deactivateTarget.id)
      toast.success('Scope assignment deactivated.')
      setDeactivateTarget(null)
    } catch (err: any) {
      toast.error(err?.message || 'Failed to deactivate assignment.')
    } finally {
      setIsDeactivating(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header and Add Button */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
            <GitBranch className="h-6 w-6 text-primary shrink-0" />
            {t('assignments.title', 'Scope Assignments & Specificity Hierarchy')}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t(
              'subtitle',
              'Assign price lists to commercial scopes. The engine strictly resolves highest Specificity Rank (Customer 700 → Company 100).',
            )}
          </p>
        </div>
        <PermissionGate permission="products.price_list.assign">
          <Button onClick={() => setIsCreateOpen(true)} className="gap-2 h-9 w-full sm:w-auto">
            <Plus className="h-4 w-4" /> {t('assignments.assignToList', 'New Scope Assignment')}
          </Button>
        </PermissionGate>
      </div>

      {/* Specificity Hierarchy Legend Card */}
      <Card className="bg-muted/30 border-primary/20">
        <CardHeader className="py-3 px-4">
          <CardTitle className="text-xs font-semibold flex items-center gap-2 text-primary">
            <ShieldCheck className="h-4 w-4" />
            Resolution Priority Hierarchy (Specific to General)
          </CardTitle>
        </CardHeader>
        <CardContent className="py-2 px-4 pb-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge className="bg-blue-600 text-white gap-1">1. Customer (700)</Badge>
            <span className="text-muted-foreground">→</span>
            <Badge className="bg-indigo-600 text-white gap-1">2. Customer Group (600)</Badge>
            <span className="text-muted-foreground">→</span>
            <Badge className="bg-purple-600 text-white gap-1">3. POS Terminal (500)</Badge>
            <span className="text-muted-foreground">→</span>
            <Badge className="bg-emerald-600 text-white gap-1">4. Store (400)</Badge>
            <span className="text-muted-foreground">→</span>
            <Badge className="bg-amber-600 text-white gap-1">5. Branch (300)</Badge>
            <span className="text-muted-foreground">→</span>
            <Badge className="bg-cyan-600 text-white gap-1">6. Channel (200)</Badge>
            <span className="text-muted-foreground">→</span>
            <Badge variant="outline" className="gap-1">7. Company Default (100)</Badge>
          </div>
        </CardContent>
      </Card>

      {/* Assignments Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Scope Type</TableHead>
                <TableHead>Target Entity</TableHead>
                <TableHead>Rank</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Assigned Price List</TableHead>
                <TableHead>Validity Window</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                    Loading assignments...
                  </TableCell>
                </TableRow>
              ) : assignments.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="h-32 text-center text-xs text-muted-foreground">
                    No active scope assignments configured.
                  </TableCell>
                </TableRow>
              ) : (
                assignments.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <div className="flex items-center gap-1.5 font-semibold text-xs">
                        {getScopeIcon(a.scopeType)}
                        {a.scopeType}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {a.targetId ? (
                        a.targetId
                      ) : (
                        <span className="text-muted-foreground italic">Entire Enterprise</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        Rank {a.specificityRank}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono font-bold text-xs text-primary">
                      {a.priority}
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold text-xs text-foreground flex items-center gap-1.5 flex-wrap">
                        <span>{a.priceListName || a.priceListCode || `List #${a.priceListId}`}</span>
                        {a.priceListStatus && a.priceListStatus !== 'ACTIVE' && (
                          <Badge
                            variant="outline"
                            className="text-[10px] border-rose-400/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300"
                          >
                            Master {a.priceListStatus}
                          </Badge>
                        )}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono">
                        {a.priceListCode}
                      </div>
                    </TableCell>
                    <TableCell className="text-[11px] text-muted-foreground whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {new Date(a.validFrom).toLocaleDateString()}
                        {' → '}
                        {a.validTo ? new Date(a.validTo).toLocaleDateString() : 'Forever'}
                      </div>
                    </TableCell>
                    <TableCell>
                      {a.isActive ? (
                        <Badge variant="success" className="text-[10px]">
                          Active
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[10px]">
                          Inactive
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {a.isActive && (
                        <PermissionGate permission="products.price_list.assign">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive hover:bg-destructive/10"
                            onClick={() => setDeactivateTarget(a)}
                            title="Deactivate assignment"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </PermissionGate>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create Assignment Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="sm:max-w-[560px] max-h-[92vh] flex flex-col p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-4 sm:px-6 pt-5 pb-4 border-b border-border shrink-0">
            <div className="flex items-center gap-2.5 pr-6">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary shrink-0">
                <GitBranch className="w-4 h-4" />
              </div>
              <div>
                <DialogTitle>New Scope Assignment</DialogTitle>
                <DialogDescription className="mt-0.5">
                  Direct a Price List to a customer, branch, store, terminal, channel, or company-wide scope.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4">
              {formError && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="assign-price-list" className="text-xs font-medium">
                  Price List <span className="text-destructive">*</span>
                </Label>
                <Combobox
                  id="assign-price-list"
                  options={priceListOptions}
                  value={priceListId}
                  onChange={(val) => {
                    setPriceListId(val)
                    setFormError(null)
                  }}
                  placeholder="Select price list..."
                  searchPlaceholder="Search price list name or code..."
                  emptyText="No price lists found."
                  triggerClassName="h-9 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="assign-scope-type" className="text-xs font-medium">
                    Scope Level <span className="text-destructive">*</span>
                  </Label>
                  <Combobox
                    id="assign-scope-type"
                    options={SCOPE_OPTIONS}
                    value={scopeType}
                    onChange={handleScopeChange}
                    placeholder="Select scope level..."
                    searchPlaceholder="Search scope level..."
                    triggerClassName="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="assign-priority" className="text-xs font-medium">
                    Priority Tie-Breaker <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="assign-priority"
                    type="number"
                    min="1"
                    value={priority}
                    onChange={(e) => setPriority(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="h-9 text-xs font-mono"
                    required
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Higher integer wins ties within the same scope.
                  </p>
                </div>
              </div>

              {scopeType === 'COMPANY' ? (
                <Alert>
                  <Info className="h-4 w-4" />
                  <AlertDescription>
                    <strong>Company Universal (Rank 100)</strong> applies across the entire
                    enterprise whenever no more specific scope assignment matches.
                  </AlertDescription>
                </Alert>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="assign-target-entity" className="text-xs font-medium">
                    Target {SCOPE_TARGET_LABELS[scopeType]}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Combobox
                    id="assign-target-entity"
                    options={targetOptions}
                    value={targetId}
                    onChange={(val) => {
                      setTargetId(val)
                      setFormError(null)
                    }}
                    disabled={isLoadingTargets}
                    placeholder={
                      isLoadingTargets
                        ? `Loading ${SCOPE_TARGET_LABELS[scopeType].toLowerCase()}s...`
                        : `Search and select ${SCOPE_TARGET_LABELS[scopeType].toLowerCase()}...`
                    }
                    searchPlaceholder={`Search ${SCOPE_TARGET_LABELS[scopeType].toLowerCase()} by name or code...`}
                    emptyText={`No active ${SCOPE_TARGET_LABELS[scopeType].toLowerCase()} records found.`}
                    triggerClassName="h-9 text-xs"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 rounded-lg border border-border bg-muted/20 p-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="validFrom" className="text-xs font-medium">
                    Valid From <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="validFrom"
                    type="datetime-local"
                    value={validFrom}
                    onChange={(e) => setValidFrom(e.target.value)}
                    className="h-9 text-xs"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="validTo" className="text-xs font-medium">
                    Valid To (Optional)
                  </Label>
                  <Input
                    id="validTo"
                    type="datetime-local"
                    value={validTo}
                    onChange={(e) => setValidTo(e.target.value)}
                    className="h-9 text-xs"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Leave empty for perpetual validity.
                  </p>
                </div>
              </div>
            </div>

            <DialogFooter className="px-4 sm:px-6 py-3.5 border-t border-border bg-muted/20 flex-col-reverse sm:flex-row sm:justify-end gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                {isSubmitting ? 'Validating...' : 'Assign Price List'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deactivate Confirmation AlertDialog */}
      <AlertDialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(open) => !open && !isDeactivating && setDeactivateTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="w-4 h-4" />
              Deactivate Scope Assignment?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This will deactivate the{' '}
              <strong className="text-foreground">{deactivateTarget?.scopeType}</strong>{' '}
              assignment for{' '}
              <span className="font-mono font-semibold text-foreground">
                {deactivateTarget?.priceListName || deactivateTarget?.priceListCode}
              </span>
              . Active transactions will immediately fall back to lower-specificity price lists.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeactivating}>Keep Active</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                void handleConfirmDeactivate()
              }}
              disabled={isDeactivating}
              className="bg-rose-600 text-white hover:bg-rose-500"
            >
              {isDeactivating && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Deactivate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Conflict Warning Dialog */}
      <AssignmentConflictDialog
        isOpen={Boolean(conflictData?.hasConflict)}
        onClose={() => setConflictData(null)}
        conflictingAssignments={conflictData?.conflictingAssignments ?? []}
        message={conflictData?.message}
      />

      {/* Customer-Specific Pricing Governance Callout */}
      <Card className="border-border/70 bg-muted/20">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Info className="h-4 w-4 text-primary" />
            Unified Pricing Precedence &amp; Customer-Specific Rules
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground space-y-1">
          <p>
            Customer &amp; Customer-Group negotiated rules (manageable in Customer Details → Pricing or Customer Group Details) are evaluated before Price List Assignments inside the centralized Pricing Engine.
          </p>
          <p>
            If a higher-specificity Price List does not price an item, resolution automatically cascades down eligible Channel, Branch, Store, and Company Default Price Lists.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
