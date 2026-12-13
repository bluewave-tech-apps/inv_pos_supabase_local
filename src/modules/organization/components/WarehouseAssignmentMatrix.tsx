/**
 * Warehouse Assignment Matrix Component
 * Feature: 005-store-warehouse-assignment
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  Warehouse,
  Plus,
  CheckCircle2,
  Clock,
  XCircle,
  Power,
  Edit2,
  Layers,
  AlertTriangle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DatePicker } from '@/components/ui/date-picker'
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
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { AssignWarehouseDialog } from './AssignWarehouseDialog'
import type {
  StoreWarehouseAssignmentDTO,
  AssignableWarehouseOptionDTO,
  AssignWarehouseInput,
  UpdateAssignmentCapabilitiesInput,
} from '../types/store-warehouse.types'

export interface WarehouseAssignmentMatrixProps {
  storeId: string
  storeName: string
  storeCode?: string
  storeBranchId?: string
  storeBranchName?: string
  assignments: StoreWarehouseAssignmentDTO[]
  availableWarehouses?: AssignableWarehouseOptionDTO[]
  isLoading?: boolean
  isLoadingWarehouses?: boolean
  canAssign?: boolean
  canUpdate?: boolean
  canDeactivate?: boolean
  onAssign: (data: AssignWarehouseInput) => Promise<StoreWarehouseAssignmentDTO | void>
  onUpdateCapabilities: (id: string, data: UpdateAssignmentCapabilitiesInput) => Promise<void>
  onDeactivate: (id: string) => Promise<boolean | void>
}

export const WarehouseAssignmentMatrix: React.FC<WarehouseAssignmentMatrixProps> = ({
  storeId,
  storeName,
  storeCode,
  storeBranchId,
  storeBranchName,
  assignments,
  availableWarehouses = [],
  isLoading = false,
  isLoadingWarehouses = false,
  canAssign = true,
  canUpdate = true,
  canDeactivate = true,
  onAssign,
  onUpdateCapabilities,
  onDeactivate,
}) => {
  const { t } = useTranslation('stores')
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false)
  const [editingAssignment, setEditingAssignment] = useState<StoreWarehouseAssignmentDTO | null>(null)
  const [priority, setPriority] = useState(1)
  const [canSell, setCanSell] = useState(true)
  const [canFulfill, setCanFulfill] = useState(true)
  const [canReplenish, setCanReplenish] = useState(true)
  const [canReceiveReturns, setCanReceiveReturns] = useState(true)
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10))
  const [effectiveTo, setEffectiveTo] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [editError, setEditError] = useState<string | null>(null)

  const handleOpenAssign = () => {
    setActionError(null)
    setIsAssignDialogOpen(true)
  }

  const handleOpenEdit = (assignment: StoreWarehouseAssignmentDTO) => {
    setEditError(null)
    setEditingAssignment(assignment)
    setPriority(assignment.priority)
    setCanSell(assignment.canSell)
    setCanFulfill(assignment.canFulfill)
    setCanReplenish(assignment.canReplenish)
    setCanReceiveReturns(assignment.canReceiveReturns)
    setEffectiveFrom(assignment.effectiveFrom.slice(0, 10))
    setEffectiveTo(assignment.effectiveTo ? assignment.effectiveTo.slice(0, 10) : '')
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingAssignment) return

    setIsSubmitting(true)
    setEditError(null)
    try {
      await onUpdateCapabilities(editingAssignment.id, {
        canSell,
        canFulfill,
        canReplenish,
        canReceiveReturns,
        priority: Number(priority),
        effectiveFrom: new Date(effectiveFrom).toISOString(),
        effectiveTo: effectiveTo ? new Date(effectiveTo).toISOString() : null,
      })
      toast.success(
        t('matrix.updateSuccess', 'Updated capabilities for {{warehouse}}', {
          warehouse: editingAssignment.warehouseName,
        })
      )
      setEditingAssignment(null)
    } catch (err: any) {
      setEditError(
        err?.message || t('matrix.updateFailed', 'Failed to update assignment capabilities')
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeactivateClick = async (assignment: StoreWarehouseAssignmentDTO) => {
    setActionError(null)
    try {
      const didDeactivate = await onDeactivate(assignment.id)
      if (didDeactivate === false) return
      toast.success(
        t('matrix.deactivateSuccess', 'Deactivated link to {{warehouse}}', {
          warehouse: assignment.warehouseName,
        })
      )
    } catch (err: any) {
      const msg =
        err?.message || t('matrix.deactivateFailed', 'Failed to deactivate warehouse link')
      setActionError(msg)
      toast.error(msg)
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <CheckCircle2 className="h-3 w-3" />
            {t('status.approved')}
          </span>
        )
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
            <Clock className="h-3 w-3" />
            {t('status.pending')}
          </span>
        )
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300">
            <XCircle className="h-3 w-3" />
            {t('status.rejected')}
          </span>
        )
      default:
        return null
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
            <Layers className="h-4 w-4 text-purple-600" />
            {t('matrix.assignedFacilities', { count: assignments.length })}
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            {t('matrix.subtitle')}
          </p>
        </div>

        <Button
          onClick={handleOpenAssign}
          size="sm"
          disabled={!canAssign}
          title={
            canAssign
              ? t('matrix.linkWarehouse')
              : t('matrix.requiresAssignPerm', 'Requires warehouse assignment permission')
          }
          className="gap-1.5"
        >
          <Plus className="h-4 w-4" />
          {t('matrix.linkWarehouse')}
        </Button>
      </div>

      {actionError && (
        <div className="flex items-center justify-between gap-2 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="font-semibold hover:opacity-80 cursor-pointer"
          >
            {t('common.dismiss', 'Dismiss')}
          </button>
        </div>
      )}

      {/* Assignment Table */}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden shadow-sm">
        <Table>
          <TableHeader>
            <TableRow className="bg-zinc-50 dark:bg-zinc-800/50">
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400">
                {t('matrix.colFacility')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400">
                {t('matrix.colBranchScope')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400 text-center">
                {t('matrix.colPriority')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400 text-center">
                {t('matrix.colCanSell')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400 text-center">
                {t('matrix.colCanFulfill')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400 text-center">
                {t('matrix.colCanReplenish')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400 text-center">
                {t('matrix.colReturns')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400">
                {t('matrix.colDefaultSource')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400 text-center">
                {t('matrix.colApproval')}
              </TableHead>
              <TableHead className="font-semibold text-xs text-zinc-600 dark:text-zinc-400 text-end pe-4">
                {t('matrix.colActions')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-10 text-xs text-zinc-500">
                  {t('matrix.loading')}
                </TableCell>
              </TableRow>
            ) : assignments.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10} className="text-center py-10 text-zinc-500">
                  <Warehouse className="h-8 w-8 mx-auto text-zinc-300 dark:text-zinc-600 mb-2" />
                  <p className="text-sm font-medium">{t('matrix.emptyTitle')}</p>
                  <p className="text-xs text-zinc-400 mt-1">
                    {t('matrix.emptySubtitle')}
                  </p>
                </TableCell>
              </TableRow>
            ) : (
              assignments.map((a) => (
                <TableRow
                  key={a.id}
                  className={`hover:bg-zinc-50/50 dark:hover:bg-zinc-800/40 ${
                    !a.isActive ? 'opacity-50 bg-zinc-50/20' : ''
                  }`}
                >
                  <TableCell>
                    <div className="font-medium text-xs text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <span className="font-mono text-zinc-600 dark:text-zinc-400">
                        {a.warehouseCode}
                      </span>
                      <span>- {a.warehouseName}</span>
                      {a.isCentral && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                          {t('matrix.centralHub')}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-zinc-600 dark:text-zinc-400">
                    {a.branchName}
                  </TableCell>
                  <TableCell className="text-center">
                    <span className="inline-flex items-center justify-center font-mono text-xs font-bold w-6 h-6 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200">
                      {a.priority}
                    </span>
                  </TableCell>
                  <TableCell className="text-center">
                    <span
                      className={`text-xs font-semibold ${
                        a.canSell ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-300'
                      }`}
                    >
                      {a.canSell ? '✓' : '—'}
                    </span>
                  </TableCell>
                  <TableCell className="text-center">
                    <span
                      className={`text-xs font-semibold ${
                        a.canFulfill ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-300'
                      }`}
                    >
                      {a.canFulfill ? '✓' : '—'}
                    </span>
                  </TableCell>
                  <TableCell className="text-center">
                    <span
                      className={`text-xs font-semibold ${
                        a.canReplenish ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-300'
                      }`}
                    >
                      {a.canReplenish ? '✓' : '—'}
                    </span>
                  </TableCell>
                  <TableCell className="text-center">
                    <span
                      className={`text-xs font-semibold ${
                        a.canReceiveReturns
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-zinc-300'
                      }`}
                    >
                      {a.canReceiveReturns ? '✓' : '—'}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-0.5 text-[10px]">
                      {a.isDefaultSalesSource && (
                        <span className="text-blue-700 dark:text-blue-300 font-semibold">
                          {t('matrix.defaultSalesBadge')}
                        </span>
                      )}
                      {a.isDefaultFulfillmentSource && (
                        <span className="text-purple-700 dark:text-purple-300 font-semibold">
                          {t('matrix.defaultFulfillmentBadge')}
                        </span>
                      )}
                      {a.isDefaultReplenishmentSource && (
                        <span className="text-amber-700 dark:text-amber-300 font-semibold">
                          {t('matrix.defaultRestockBadge')}
                        </span>
                      )}
                      {!a.isDefaultSalesSource &&
                        !a.isDefaultFulfillmentSource &&
                        !a.isDefaultReplenishmentSource && (
                          <span className="text-zinc-400 italic">{t('matrix.standardSource')}</span>
                        )}
                    </div>
                  </TableCell>
                  <TableCell className="text-center">{getStatusBadge(a.approvalStatus)}</TableCell>
                  <TableCell className="text-end pe-4">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={!canUpdate}
                        className="h-7 w-7 p-0 text-zinc-500 hover:text-primary-text disabled:opacity-40"
                        title={
                          canUpdate
                            ? t('matrix.editCapabilitiesTooltip')
                            : t('matrix.requiresUpdatePerm', 'Requires update assignment permission')
                        }
                        onClick={() => handleOpenEdit(a)}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      {a.isActive && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={!canDeactivate}
                          className="h-7 w-7 p-0 text-zinc-500 hover:text-red-600 disabled:opacity-40"
                          title={
                            canDeactivate
                              ? t('matrix.deactivateLinkTooltip')
                              : t(
                                  'matrix.requiresDeactivatePerm',
                                  'Requires deactivate assignment permission'
                                )
                          }
                          onClick={() => handleDeactivateClick(a)}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Assign Warehouse Modal */}
      <AssignWarehouseDialog
        open={isAssignDialogOpen}
        onOpenChange={setIsAssignDialogOpen}
        storeId={storeId}
        storeName={storeName}
        storeCode={storeCode}
        storeBranchId={storeBranchId}
        storeBranchName={storeBranchName}
        assignments={assignments}
        availableWarehouses={availableWarehouses}
        isLoadingWarehouses={isLoadingWarehouses}
        onAssign={onAssign}
      />

      {/* Edit Capabilities Modal */}
      {editingAssignment && (
        <Dialog open={Boolean(editingAssignment)} onOpenChange={() => setEditingAssignment(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>
                {t('matrix.editModalTitle', { warehouseName: editingAssignment.warehouseName })}
              </DialogTitle>
            </DialogHeader>

            <form onSubmit={handleSaveEdit} className="space-y-4 py-2">
              {editError && (
                <div className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="edit-routing-priority"
                    className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                  >
                    {t('matrix.routingPriority')} *
                  </label>
                  <Input
                    id="edit-routing-priority"
                    type="number"
                    min={1}
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    className="h-9 text-sm"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-effective-to"
                    className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                  >
                    {t('matrix.effectiveToOptional')}
                  </label>
                  <div id="edit-effective-to">
                    <DatePicker
                      value={effectiveTo}
                      onChange={setEffectiveTo}
                      allowClear
                      className="h-9 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Capability Checklist */}
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border border-zinc-200 dark:border-zinc-700 space-y-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canSell}
                    onChange={(e) => setCanSell(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>{t('matrix.canSellShort')}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canFulfill}
                    onChange={(e) => setCanFulfill(e.target.checked)}
                    className="rounded text-purple-600"
                  />
                  <span>{t('matrix.canFulfillShort')}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canReplenish}
                    onChange={(e) => setCanReplenish(e.target.checked)}
                    className="rounded text-amber-600"
                  />
                  <span>{t('matrix.canReplenishShort')}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={canReceiveReturns}
                    onChange={(e) => setCanReceiveReturns(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <span>{t('matrix.canReceiveReturnsShort')}</span>
                </label>
              </div>

              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingAssignment(null)}
                  disabled={isSubmitting}
                >
                  {t('matrix.cancel')}
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? t('matrix.updating') : t('matrix.saveCapabilities')}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

