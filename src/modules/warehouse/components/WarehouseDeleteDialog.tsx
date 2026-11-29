import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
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
import {
  AlertTriangle,
  CheckCircle2,
  Edit2,
  Loader2,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import { useSoftDeleteWarehouse, useWarehouseUsage } from '../queries/useWarehouses'
import type { WarehouseListItemDTO, WarehouseUsageCategoryKey } from '../types/warehouse.types'

interface WarehouseDeleteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  warehouse: WarehouseListItemDTO | null
  canUpdate?: boolean
  onOpenEdit?: (warehouse: WarehouseListItemDTO) => void
  onSuccess?: () => void
}

export const WarehouseDeleteDialog: React.FC<WarehouseDeleteDialogProps> = ({
  open,
  onOpenChange,
  warehouse,
  canUpdate = false,
  onOpenEdit,
  onSuccess,
}) => {
  const { t } = useTranslation()
  const [reason, setReason] = useState('')
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    data: usage,
    isLoading: isCheckingUsage,
    error: usageError,
  } = useWarehouseUsage(warehouse?.id ?? null, open && Boolean(warehouse?.id))

  const deleteMutation = useSoftDeleteWarehouse()

  useEffect(() => {
    if (open) {
      setReason('')
      setServerError(null)
    }
  }, [open, warehouse?.id])

  const getCategoryLabel = (key: WarehouseUsageCategoryKey) => {
    switch (key) {
      case 'inventory_stock':
        return t('lookups.pages.warehouses.usageCatInventory', 'Inventory & Stock')
      case 'purchasing_sales':
        return t('lookups.pages.warehouses.usageCatPurchasingSales', 'Purchasing & Sales')
      case 'transfers_fulfillment':
        return t('lookups.pages.warehouses.usageCatTransfersFulfillment', 'Transfers & Fulfillment')
      case 'channels_pos_rbac':
        return t('lookups.pages.warehouses.usageCatChannelsPosRbac', 'Stores, POS & RBAC')
      case 'topology_config':
        return t('lookups.pages.warehouses.usageCatTopology', 'Zones, Bins & Settings')
    }
  }

  const getItemLabel = (key: string) =>
    t(`lookups.pages.warehouses.usageItems.${key}`, key)

  const handleConfirmDelete = async () => {
    if (!warehouse) return
    setServerError(null)
    try {
      await deleteMutation.mutateAsync({
        warehouseId: warehouse.id,
        reason: reason.trim() || null,
      })
      onOpenChange(false)
      onSuccess?.()
    } catch (err: any) {
      setServerError(
        err?.message ||
          t('lookups.pages.warehouses.errorDelete', 'Failed to delete warehouse')
      )
    }
  }

  const blockingCategories = usage?.categories.filter((c) => c.count > 0) ?? []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Trash2 className="h-5 w-5 text-rose-500" />
            <DialogTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
              {t('lookups.pages.warehouses.deleteDialogTitle', 'Delete Warehouse')}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
            {warehouse
              ? `${warehouse.warehouseCode} — ${warehouse.name}`
              : ''}
          </DialogDescription>
        </DialogHeader>

        {isCheckingUsage ? (
          <div className="flex flex-col items-center justify-center py-10 text-slate-500">
            <Loader2 className="h-7 w-7 animate-spin text-amber-500 mb-2" />
            <p className="text-xs font-medium">
              {t(
                'lookups.pages.warehouses.checkingUsage',
                'Checking warehouse references across inventory, POS, and transactions...'
              )}
            </p>
          </div>
        ) : usageError ? (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400">
            {(usageError as Error)?.message ||
              t('lookups.pages.warehouses.errorCheckingUsage', 'Failed to verify warehouse usage')}
          </div>
        ) : usage?.isUsed ? (
          <div className="space-y-4 py-1 text-xs">
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {t(
                    'lookups.pages.warehouses.deleteBlockedTitle',
                    'Deletion Blocked — Warehouse Is Already In Use'
                  )}
                </p>
                <p>
                  {t('lookups.pages.warehouses.deleteBlockedDesc', {
                    count: usage.totalReferences,
                    defaultValue:
                      'This warehouse has {{count}} linked operational, inventory, POS, or configuration record(s) and cannot be deleted.',
                  })}
                </p>
              </div>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {blockingCategories.map((cat) => (
                <div
                  key={cat.key}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 space-y-1.5"
                >
                  <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                    <span>{getCategoryLabel(cat.key)}</span>
                    <span className="font-mono text-rose-600 dark:text-rose-400">{cat.count}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                    {cat.items.map((item) => (
                      <div key={item.key} className="flex items-center justify-between">
                        <span className="truncate">{getItemLabel(item.key)}</span>
                        <span className="font-mono font-medium">{item.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
              <span>
                {t(
                  'lookups.pages.warehouses.deleteBlockedAdvice',
                  'To stop new operations in this warehouse without breaking historical records, edit its operational status to INACTIVE or CLOSED instead.'
                )}
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-1 text-xs">
            {serverError && (
              <div className="p-2.5 text-xs text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 rounded border border-rose-200 dark:border-rose-900">
                {serverError}
              </div>
            )}

            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {t('lookups.pages.warehouses.deleteEligibleTitle', 'No Dependencies Detected')}
                </p>
                <p>
                  {t(
                    'lookups.pages.warehouses.deleteEligibleDesc',
                    'This warehouse has zero linked inventory, POS, transaction, or topology records and is eligible for soft deletion.'
                  )}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 space-y-1">
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                {t('lookups.pages.warehouses.softDeleteNoticeTitle', 'Soft-Delete Behavior')}
              </p>
              <p>
                {t(
                  'lookups.pages.warehouses.softDeleteNoticeDesc',
                  'The warehouse status will be changed to DELETED. The record stays saved in the database for audit integrity, will not be loaded on any active screen, and its warehouse code will become available for reuse.'
                )}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('lookups.pages.warehouses.deleteReasonLabel', 'Deletion Reason (Optional)')}
              </label>
              <Input
                type="text"
                placeholder={t(
                  'lookups.pages.warehouses.deleteReasonPlaceholder',
                  'e.g. Duplicate facility created during setup'
                )}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                className="text-xs"
              />
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={deleteMutation.isPending}
            className="text-xs"
          >
            {t('common.close', 'Close')}
          </Button>

          {!isCheckingUsage && usage?.isUsed && canUpdate && warehouse && onOpenEdit && (
            <Button
              type="button"
              size="sm"
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-xs gap-1.5"
              onClick={() => {
                onOpenChange(false)
                onOpenEdit(warehouse)
              }}
            >
              <Edit2 className="h-3.5 w-3.5" />
              {t('lookups.pages.warehouses.editStatusInstead', 'Edit Status Instead')}
            </Button>
          )}

          {!isCheckingUsage && usage && !usage.isUsed && (
            <Button
              type="button"
              size="sm"
              disabled={deleteMutation.isPending}
              onClick={handleConfirmDelete}
              className="bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs gap-1.5"
            >
              {deleteMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t('lookups.pages.warehouses.confirmDeleteBtn', 'Confirm Delete Warehouse')}</span>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
