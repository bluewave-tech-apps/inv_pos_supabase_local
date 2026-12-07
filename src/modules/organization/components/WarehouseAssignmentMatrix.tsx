/**
 * Warehouse Assignment Matrix Component
 * Feature: 005-store-warehouse-assignment
 */

import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Warehouse,
  Plus,
  CheckCircle2,
  Clock,
  XCircle,
  Power,
  Edit2,
  ShieldCheck,
  Building2,
  Layers,
  ArrowUpDown,
  Calendar,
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
import type {
  StoreWarehouseAssignmentDTO,
  AssignWarehouseInput,
  UpdateAssignmentCapabilitiesInput,
} from '../types/store-warehouse.types'

export interface WarehouseAssignmentMatrixProps {
  storeId: string
  storeName: string
  assignments: StoreWarehouseAssignmentDTO[]
  availableWarehouses?: Array<{
    id: string
    warehouseCode: string
    name: string
    isCentral: boolean
    branchName: string
  }>
  isLoading?: boolean
  onAssign: (data: AssignWarehouseInput) => Promise<void>
  onUpdateCapabilities: (id: string, data: UpdateAssignmentCapabilitiesInput) => Promise<void>
  onDeactivate: (id: string) => Promise<void>
}

export const WarehouseAssignmentMatrix: React.FC<WarehouseAssignmentMatrixProps> = ({
  storeId,
  storeName,
  assignments,
  availableWarehouses = [],
  isLoading = false,
  onAssign,
  onUpdateCapabilities,
  onDeactivate,
}) => {
  const { t } = useTranslation('stores')
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false)
  const [editingAssignment, setEditingAssignment] = useState<StoreWarehouseAssignmentDTO | null>(null)
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('')
  const [priority, setPriority] = useState(1)
  const [canSell, setCanSell] = useState(true)
  const [canFulfill, setCanFulfill] = useState(true)
  const [canReplenish, setCanReplenish] = useState(true)
  const [canReceiveReturns, setCanReceiveReturns] = useState(true)
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10))
  const [effectiveTo, setEffectiveTo] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Filter out already assigned warehouses
  const unassignedWarehouses = availableWarehouses.filter(
    (w) => !assignments.some((a) => a.warehouseId === w.id && a.isActive)
  )

  const handleOpenAssign = () => {
    setSelectedWarehouseId(unassignedWarehouses[0]?.id || '')
    setPriority(assignments.length + 1)
    setCanSell(true)
    setCanFulfill(true)
    setCanReplenish(true)
    setCanReceiveReturns(true)
    setEffectiveFrom(new Date().toISOString().slice(0, 10))
    setEffectiveTo('')
    setIsAssignDialogOpen(true)
  }

  const handleOpenEdit = (assignment: StoreWarehouseAssignmentDTO) => {
    setEditingAssignment(assignment)
    setPriority(assignment.priority)
    setCanSell(assignment.canSell)
    setCanFulfill(assignment.canFulfill)
    setCanReplenish(assignment.canReplenish)
    setCanReceiveReturns(assignment.canReceiveReturns)
    setEffectiveFrom(assignment.effectiveFrom.slice(0, 10))
    setEffectiveTo(assignment.effectiveTo ? assignment.effectiveTo.slice(0, 10) : '')
  }

  const handleSaveAssign = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedWarehouseId) return

    setIsSubmitting(true)
    try {
      await onAssign({
        storeId,
        warehouseId: selectedWarehouseId,
        canSell,
        canFulfill,
        canReplenish,
        canReceiveReturns,
        priority: Number(priority),
        effectiveFrom: new Date(effectiveFrom).toISOString(),
        effectiveTo: effectiveTo ? new Date(effectiveTo).toISOString() : null,
      })
      setIsAssignDialogOpen(false)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingAssignment) return

    setIsSubmitting(true)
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
      setEditingAssignment(null)
    } finally {
      setIsSubmitting(false)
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

        <Button onClick={handleOpenAssign} size="sm" className="gap-1.5">
          <Plus className="h-4 w-4" />
          {t('matrix.linkWarehouse')}
        </Button>
      </div>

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
                        className="h-7 w-7 p-0 text-zinc-500 hover:text-primary-text"
                        title={t('matrix.editCapabilitiesTooltip')}
                        onClick={() => handleOpenEdit(a)}
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </Button>
                      {a.isActive && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 text-zinc-500 hover:text-red-600"
                          title={t('matrix.deactivateLinkTooltip')}
                          onClick={() => onDeactivate(a.id)}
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
      <Dialog open={isAssignDialogOpen} onOpenChange={setIsAssignDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('matrix.linkModalTitle', { storeName })}</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveAssign} className="space-y-4 py-2">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('matrix.selectFacilityLabel')} *
              </label>
              <select
                value={selectedWarehouseId}
                onChange={(e) => setSelectedWarehouseId(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm"
                required
              >
                <option value="">{t('matrix.selectWarehouseOption')}</option>
                {unassignedWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.warehouseCode} - {w.name} ({w.branchName}) {w.isCentral ? t('matrix.centralTag') : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('matrix.routingPriority')} *
                </label>
                <Input
                  type="number"
                  min={1}
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value))}
                  className="h-9 text-sm"
                  required
                />
                <span className="text-[10px] text-zinc-400">{t('matrix.priorityHint')}</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('matrix.effectiveFrom')}
                </label>
                <DatePicker
                  value={effectiveFrom}
                  onChange={setEffectiveFrom}
                  className="h-9 text-sm"
                />
              </div>
            </div>

            {/* Capability Checklist */}
            <div className="p-3 bg-zinc-50 dark:bg-zinc-800/50 rounded-lg border border-zinc-200 dark:border-zinc-700 space-y-2 text-xs">
              <h4 className="font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('routing.capabilities')}
              </h4>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={canSell}
                  onChange={(e) => setCanSell(e.target.checked)}
                  className="rounded text-blue-600"
                />
                <span>{t('matrix.canSellFull')}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={canFulfill}
                  onChange={(e) => setCanFulfill(e.target.checked)}
                  className="rounded text-purple-600"
                />
                <span>{t('matrix.canFulfillFull')}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={canReplenish}
                  onChange={(e) => setCanReplenish(e.target.checked)}
                  className="rounded text-amber-600"
                />
                <span>{t('matrix.canReplenishFull')}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={canReceiveReturns}
                  onChange={(e) => setCanReceiveReturns(e.target.checked)}
                  className="rounded text-emerald-600"
                />
                <span>{t('matrix.canReceiveReturnsFull')}</span>
              </label>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsAssignDialogOpen(false)}
                disabled={isSubmitting}
              >
                {t('matrix.cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting || !selectedWarehouseId}>
                {isSubmitting ? t('matrix.linking') : t('matrix.linkWarehouse')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('matrix.routingPriority')} *
                  </label>
                  <Input
                    type="number"
                    min={1}
                    value={priority}
                    onChange={(e) => setPriority(Number(e.target.value))}
                    className="h-9 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('matrix.effectiveToOptional')}
                  </label>
                  <DatePicker
                    value={effectiveTo}
                    onChange={setEffectiveTo}
                    allowClear
                    className="h-9 text-sm"
                  />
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

