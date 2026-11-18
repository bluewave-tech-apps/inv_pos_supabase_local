/**
 * Scope Assignments Manager Component
 * Feature: 012-price-list-engine
 * @module modules/pricing/components/AssignmentsManager
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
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
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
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
import { Label } from '@/components/ui/label'
import { AssignmentConflictDialog } from './AssignmentConflictDialog'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import { SPECIFICITY_RANKS } from '../types/pricing.types'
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
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Form state
  const [priceListId, setPriceListId] = useState(priceLists[0]?.id ?? '')
  const [scopeType, setScopeType] = useState<ScopeType>('CUSTOMER')
  const [targetId, setTargetId] = useState('')
  const [priority, setPriority] = useState(1)
  const [validFrom, setValidFrom] = useState(new Date().toISOString().slice(0, 16))
  const [validTo, setValidTo] = useState('')

  const getScopeIcon = (scope: ScopeType) => {
    switch (scope) {
      case 'CUSTOMER':
        return <User className="h-3.5 w-3.5 text-blue-600" />
      case 'CUSTOMER_GROUP':
        return <Users className="h-3.5 w-3.5 text-indigo-600" />
      case 'POS_TERMINAL':
        return <Terminal className="h-3.5 w-3.5 text-purple-600" />
      case 'STORE':
        return <Store className="h-3.5 w-3.5 text-emerald-600" />
      case 'BRANCH':
        return <Building className="h-3.5 w-3.5 text-amber-600" />
      case 'SALES_CHANNEL':
        return <Globe className="h-3.5 w-3.5 text-cyan-600" />
      case 'COMPANY':
        return <ShieldCheck className="h-3.5 w-3.5 text-slate-700" />
    }
  }

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setIsSubmitting(true)

    const fromIso = new Date(validFrom).toISOString()
    const toIso = validTo.trim() ? new Date(validTo).toISOString() : null
    const finalTargetId = scopeType === 'COMPANY' ? null : targetId.trim()

    try {
      // 1. Run pre-flight conflict check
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

      // 2. Create assignment
      await onCreateAssignment({
        priceListId,
        scopeType,
        targetId: finalTargetId,
        priority: Number(priority),
        validFrom: fromIso,
        validTo: toIso,
      })

      setIsCreateOpen(false)
      setTargetId('')
      setPriority(1)
    } catch (err: any) {
      setFormError(err.message || 'Failed to create assignment')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header and Add Button */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <GitBranch className="h-6 w-6 text-primary" />
            {t('assignments.title', 'Scope Assignments & Specificity Hierarchy')}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t('subtitle', 'Assign price lists to commercial scopes. The engine strictly resolves highest Specificity Rank (Customer 700 → Company 100).')}
          </p>
        </div>
        <PermissionGate permission="products.price_list.assign">
          <Button onClick={() => setIsCreateOpen(true)} className="gap-2 h-9">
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
        <CardContent className="py-2 px-4">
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
                  <TableRow key={a.id} className="hover:bg-muted/40">
                    <TableCell>
                      <div className="flex items-center gap-1.5 font-semibold text-xs">
                        {getScopeIcon(a.scopeType)}
                        {a.scopeType}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {a.targetId ? a.targetId : <span className="text-muted-foreground italic">Entire Enterprise</span>}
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
                      <div className="font-semibold text-xs text-foreground">
                        {a.priceListName || a.priceListCode || `List #${a.priceListId}`}
                      </div>
                      <div className="text-[10px] text-muted-foreground font-mono">
                        {a.priceListCode}
                      </div>
                    </TableCell>
                    <TableCell className="text-[11px] text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {new Date(a.validFrom).toLocaleDateString()}
                        {' → '}
                        {a.validTo ? new Date(a.validTo).toLocaleDateString() : 'Forever'}
                      </div>
                    </TableCell>
                    <TableCell>
                      {a.isActive ? (
                        <span className="inline-flex items-center text-xs text-emerald-600 font-medium">
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center text-xs text-muted-foreground">
                          Inactive
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {a.isActive && (
                        <PermissionGate permission="products.price_list.assign">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive hover:bg-destructive/10"
                            onClick={() => onDeactivateAssignment(a.id)}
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
        <DialogContent className="sm:max-w-[500px]">
          <form onSubmit={handleCreateSubmit}>
            <DialogHeader>
              <DialogTitle>New Scope Assignment</DialogTitle>
              <DialogDescription>
                Direct a Price List to a customer, branch, terminal, or company-wide scope.
              </DialogDescription>
            </DialogHeader>

            {formError && (
              <div className="mt-2 p-2.5 bg-destructive/10 text-destructive text-xs rounded-md">
                {formError}
              </div>
            )}

            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="priceListId">Price List</Label>
                <select
                  id="priceListId"
                  value={priceListId}
                  onChange={(e) => setPriceListId(e.target.value)}
                  className="h-10 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus:outline-hidden"
                  required
                >
                  {priceLists.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.name} ({pl.code}) - {pl.type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="scopeType">Scope Level</Label>
                <select
                  id="scopeType"
                  value={scopeType}
                  onChange={(e) => setScopeType(e.target.value as ScopeType)}
                  className="h-10 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus:outline-hidden"
                >
                  <option value="CUSTOMER">Customer (Rank 700)</option>
                  <option value="CUSTOMER_GROUP">Customer Group (Rank 600)</option>
                  <option value="POS_TERMINAL">POS Terminal (Rank 500)</option>
                  <option value="STORE">Store (Rank 400)</option>
                  <option value="BRANCH">Branch (Rank 300)</option>
                  <option value="SALES_CHANNEL">Sales Channel (Rank 200)</option>
                  <option value="COMPANY">Company Universal (Rank 100)</option>
                </select>
              </div>

              {scopeType !== 'COMPANY' && (
                <div className="grid gap-2">
                  <Label htmlFor="targetId">Target Entity ID</Label>
                  <Input
                    id="targetId"
                    placeholder={`e.g. ${scopeType === 'CUSTOMER' ? 'CUST-001' : '1'}`}
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="grid gap-2">
                <Label htmlFor="priority">Priority (Integer tie-breaker within same scope)</Label>
                <Input
                  id="priority"
                  type="number"
                  min="1"
                  value={priority}
                  onChange={(e) => setPriority(parseInt(e.target.value) || 1)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="validFrom">Valid From</Label>
                  <Input
                    id="validFrom"
                    type="datetime-local"
                    value={validFrom}
                    onChange={(e) => setValidFrom(e.target.value)}
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="validTo">Valid To (Optional)</Label>
                  <Input
                    id="validTo"
                    type="datetime-local"
                    value={validTo}
                    onChange={(e) => setValidTo(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Validating...' : 'Assign Price List'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Conflict Warning Dialog */}
      <AssignmentConflictDialog
        isOpen={Boolean(conflictData?.hasConflict)}
        onClose={() => setConflictData(null)}
        conflictingAssignments={conflictData?.conflictingAssignments ?? []}
        message={conflictData?.message}
      />
    </div>
  )
}
