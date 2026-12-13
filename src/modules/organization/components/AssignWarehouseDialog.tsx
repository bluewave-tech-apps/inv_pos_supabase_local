/**
 * Shared Assign Warehouse Modal Dialog
 * Used from Stores List quick-action and Store Details WarehouseAssignmentMatrix
 */

import React, { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Warehouse,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DatePicker } from '@/components/ui/date-picker'
import type {
  AssignWarehouseInput,
  AssignableWarehouseOptionDTO,
  StoreWarehouseAssignmentDTO,
} from '../types/store-warehouse.types'

export interface AssignWarehouseDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  storeId: string
  storeName: string
  storeCode?: string
  storeBranchId?: string
  storeBranchName?: string
  assignments: StoreWarehouseAssignmentDTO[]
  availableWarehouses: AssignableWarehouseOptionDTO[]
  isLoadingWarehouses?: boolean
  onAssign: (data: AssignWarehouseInput) => Promise<StoreWarehouseAssignmentDTO | void>
  onManageAll?: () => void
}

export const AssignWarehouseDialog: React.FC<AssignWarehouseDialogProps> = ({
  open,
  onOpenChange,
  storeId,
  storeName,
  storeCode,
  storeBranchId,
  storeBranchName,
  assignments,
  availableWarehouses,
  isLoadingWarehouses = false,
  onAssign,
  onManageAll,
}) => {
  const { t } = useTranslation('stores')
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('')
  const [priority, setPriority] = useState(1)
  const [canSell, setCanSell] = useState(true)
  const [canFulfill, setCanFulfill] = useState(true)
  const [canReplenish, setCanReplenish] = useState(true)
  const [canReceiveReturns, setCanReceiveReturns] = useState(true)
  const [effectiveFrom, setEffectiveFrom] = useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Exclude warehouses with an active link; sort same-branch first
  const unassignedWarehouses = useMemo(() => {
    const activeIds = new Set(
      assignments.filter((a) => a.isActive).map((a) => a.warehouseId)
    )
    return availableWarehouses
      .filter((w) => !activeIds.has(w.id))
      .sort((a, b) => {
        const aSame = storeBranchId && a.branchId === storeBranchId ? 0 : 1
        const bSame = storeBranchId && b.branchId === storeBranchId ? 0 : 1
        if (aSame !== bSame) return aSame - bSame
        return a.name.localeCompare(b.name)
      })
  }, [availableWarehouses, assignments, storeBranchId])

  const initialPriority = assignments.filter((a) => a.isActive).length + 1
  const firstUnassignedId = unassignedWarehouses[0]?.id || ''

  useEffect(() => {
    if (!open) return
    setErrorMessage(null)
    setPriority(initialPriority)
    setCanSell(true)
    setCanFulfill(true)
    setCanReplenish(true)
    setCanReceiveReturns(true)
    setEffectiveFrom(new Date().toISOString().slice(0, 10))
    setSelectedWarehouseId(firstUnassignedId)
  }, [open, initialPriority, firstUnassignedId])

  useEffect(() => {
    if (!open) return
    if (
      unassignedWarehouses.length > 0 &&
      !unassignedWarehouses.some((w) => w.id === selectedWarehouseId)
    ) {
      setSelectedWarehouseId(unassignedWarehouses[0].id)
    } else if (unassignedWarehouses.length === 0 && selectedWarehouseId) {
      setSelectedWarehouseId('')
    }
  }, [open, unassignedWarehouses, selectedWarehouseId])

  const selectedWarehouse = useMemo(
    () => unassignedWarehouses.find((w) => w.id === selectedWarehouseId) || null,
    [unassignedWarehouses, selectedWarehouseId]
  )

  const isSameBranch = Boolean(
    selectedWarehouse && storeBranchId && selectedWarehouse.branchId === storeBranchId
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedWarehouseId) return

    setIsSubmitting(true)
    setErrorMessage(null)
    try {
      const result = await onAssign({
        storeId,
        warehouseId: selectedWarehouseId,
        canSell,
        canFulfill,
        canReplenish,
        canReceiveReturns,
        priority: Number(priority),
        effectiveFrom: new Date(effectiveFrom).toISOString(),
        effectiveTo: null,
      })

      if (result && result.approvalStatus === 'PENDING') {
        toast.success(
          t(
            'matrix.assignSuccessPending',
            'Warehouse assignment submitted for approval ({{warehouse}})',
            { warehouse: selectedWarehouse?.name || '' }
          )
        )
      } else {
        toast.success(
          t(
            'matrix.assignSuccessApproved',
            'Warehouse "{{warehouse}}" assigned to {{store}}',
            { warehouse: selectedWarehouse?.name || '', store: storeName }
          )
        )
      }
      onOpenChange(false)
    } catch (err: any) {
      const msg =
        err?.message || t('matrix.assignFailed', 'Failed to assign warehouse to store')
      setErrorMessage(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Warehouse className="h-5 w-5 text-purple-600 dark:text-purple-400" />
            <DialogTitle>{t('matrix.linkModalTitle', { storeName })}</DialogTitle>
          </div>
          {(storeCode || storeBranchName) && (
            <DialogDescription className="flex flex-wrap items-center gap-2 text-xs pt-0.5">
              {storeCode && (
                <span className="font-mono font-semibold text-foreground">{storeCode}</span>
              )}
              {storeBranchName && (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <Building2 className="h-3 w-3" />
                  {storeBranchName}
                </span>
              )}
            </DialogDescription>
          )}
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-1">
          {errorMessage && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="assign-warehouse-select"
              className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
            >
              {t('matrix.selectFacilityLabel')} *
            </label>

            {isLoadingWarehouses ? (
              <div className="flex items-center gap-2 h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{t('common.loading', 'Loading...')}</span>
              </div>
            ) : unassignedWarehouses.length === 0 ? (
              <div className="p-3 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 text-xs text-muted-foreground">
                {t(
                  'matrix.noAvailableWarehouses',
                  'All active warehouses are already linked to this store, or no active warehouses exist.'
                )}
              </div>
            ) : (
              <select
                id="assign-warehouse-select"
                value={selectedWarehouseId}
                onChange={(e) => {
                  setSelectedWarehouseId(e.target.value)
                  setErrorMessage(null)
                }}
                className="w-full h-9 px-3 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-sm"
                required
              >
                <option value="">{t('matrix.selectWarehouseOption')}</option>
                {unassignedWarehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.warehouseCode} - {w.name} ({w.branchName}){' '}
                    {w.isCentral ? t('matrix.centralTag') : ''}
                  </option>
                ))}
              </select>
            )}

            {selectedWarehouse && (
              <div className="mt-2">
                {isSameBranch ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t(
                      'matrix.sameBranchAutoApproved',
                      'Same branch — Auto-approved immediately'
                    )}
                  </span>
                ) : selectedWarehouse.isCentral ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {t(
                      'matrix.centralHubRequiresAuth',
                      'Central Hub — Requires branch service authorization & approval'
                    )}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                    <Clock className="h-3.5 w-3.5" />
                    {t(
                      'matrix.crossBranchRequiresApproval',
                      'Cross-branch — Will be submitted as pending approval'
                    )}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="assign-routing-priority"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
              >
                {t('matrix.routingPriority')} *
              </label>
              <Input
                id="assign-routing-priority"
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
              <label
                htmlFor="assign-effective-from"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
              >
                {t('matrix.effectiveFrom')}
              </label>
              <div id="assign-effective-from">
                <DatePicker
                  value={effectiveFrom}
                  onChange={setEffectiveFrom}
                  className="h-9 text-sm"
                />
              </div>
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

          <DialogFooter className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              {onManageAll && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onManageAll}
                  className="text-xs text-purple-600 dark:text-purple-400 gap-1 px-2"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{t('matrix.manageRoutingLink', 'Manage Routing & Defaults')}</span>
                </Button>
              )}
            </div>
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
              >
                {t('matrix.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || !selectedWarehouseId || isLoadingWarehouses}
              >
                {isSubmitting ? t('matrix.linking') : t('matrix.linkWarehouse')}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
