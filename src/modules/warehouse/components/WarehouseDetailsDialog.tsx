import React from 'react'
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
import { Badge } from '@/components/ui/badge'
import {
  Warehouse,
  Building2,
  Calendar,
  Edit2,
  Trash2,
  Loader2,
  ShieldCheck,
  ShieldAlert,
  Boxes,
  ShoppingCart,
  ArrowLeftRight,
  Store,
  MapPin,
  CheckCircle2,
  Lock,
} from 'lucide-react'
import { useWarehouseDetail } from '../queries/useWarehouses'
import type { WarehouseDetailDTO, WarehouseUsageCategoryKey } from '../types/warehouse.types'

interface WarehouseDetailsDialogProps {
  isOpen: boolean
  onClose: () => void
  warehouseId: string | null
  canUpdate?: boolean
  canDelete?: boolean
  onOpenEdit?: (warehouse: WarehouseDetailDTO) => void
  onOpenDelete?: (warehouse: WarehouseDetailDTO) => void
}

const categoryIconMap: Record<WarehouseUsageCategoryKey, React.ComponentType<{ className?: string }>> = {
  inventory_stock: Boxes,
  purchasing_sales: ShoppingCart,
  transfers_fulfillment: ArrowLeftRight,
  channels_pos_rbac: Store,
  topology_config: MapPin,
}

export const WarehouseDetailsDialog: React.FC<WarehouseDetailsDialogProps> = ({
  isOpen,
  onClose,
  warehouseId,
  canUpdate = false,
  canDelete = false,
  onOpenEdit,
  onOpenDelete,
}) => {
  const { t } = useTranslation()
  const { data: warehouse, isLoading, error } = useWarehouseDetail(warehouseId, isOpen)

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

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Warehouse className="h-5 w-5 text-amber-500" />
            <DialogTitle className="text-lg font-bold">
              {warehouse?.name || t('lookups.pages.warehouses.detailsTitle', 'Warehouse Details')}
            </DialogTitle>
          </div>
          <DialogDescription>
            {t(
              'lookups.pages.warehouses.detailsSubtitle',
              'Facility configuration, operating branch, stock policies, and live ERP dependency summary.'
            )}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin text-amber-500 mb-2" />
            <p className="text-sm font-medium">
              {t('lookups.pages.warehouses.loadingDetails', 'Loading warehouse details...')}
            </p>
          </div>
        ) : error ? (
          <div className="p-4 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-sm">
            {(error as Error)?.message ||
              t('lookups.pages.warehouses.errorLoadDetails', 'Failed to load warehouse details')}
          </div>
        ) : warehouse ? (
          <div className="space-y-5 py-2">
            {/* Header Highlights */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400">
                    {warehouse.warehouseCode}
                  </span>
                  <Badge variant="outline" className="text-xs">
                    {warehouse.warehouseTypeName}
                  </Badge>
                  {warehouse.isCentral && (
                    <Badge className="bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30 text-[11px]">
                      {t('lookups.pages.warehouses.centralBadge', 'CENTRAL HUB')}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('lookups.pages.warehouses.facilityId', 'Facility ID')}: {warehouse.id}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  className={
                    warehouse.isOperational
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                      : 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30'
                  }
                >
                  {warehouse.warehouseStatusName}
                </Badge>

                {warehouse.allowNegativeStock ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                    {t('lookups.pages.warehouses.negativeAllowed', 'NEGATIVE ALLOWED')}
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                    {t('lookups.pages.warehouses.strictPositive', 'STRICT POSITIVE')}
                  </span>
                )}
              </div>
            </div>

            {/* Facility Specifications Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-amber-500" />
                  {t('lookups.pages.warehouses.operatingBranch', 'Operating Branch')}
                </span>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  {warehouse.branchName}
                </p>
                {warehouse.branchCode && (
                  <p className="font-mono text-[11px] text-slate-500">{warehouse.branchCode}</p>
                )}
              </div>

              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />
                  {t('lookups.pages.warehouses.stockAndRouting', 'Stock & Routing Policy')}
                </span>
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  {warehouse.allowNegativeStock
                    ? t('lookups.pages.warehouses.negativePolicyDesc', 'Negative inventory balance allowed')
                    : t('lookups.pages.warehouses.strictPolicyDesc', 'Strict on-hand stock validation enforced')}
                </p>
                <p className="text-[11px] text-slate-500">
                  {warehouse.isCentral
                    ? t('lookups.pages.warehouses.centralYes', 'Designated Central Distribution Hub')
                    : t('lookups.pages.warehouses.centralNo', 'Standard Branch Warehouse')}
                </p>
              </div>

              <div className="sm:col-span-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  {t('common.description', 'Description')}
                </span>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  {warehouse.description || t('lookups.pages.warehouses.noDescription', 'No facility description provided.')}
                </p>
              </div>
            </div>

            {/* Operational Usage & Dependencies */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  {t('lookups.pages.warehouses.usageSummaryTitle', 'Operational Usage & Dependencies')}
                </span>

                {warehouse.usage.isUsed ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    <Lock className="h-3 w-3" />
                    {t('lookups.pages.warehouses.inUseProtected', {
                      count: warehouse.usage.totalReferences,
                      defaultValue: 'In Use ({{count}} refs) — Deletion Protected',
                    })}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                    <CheckCircle2 className="h-3 w-3" />
                    {t('lookups.pages.warehouses.unusedEligible', 'Unused — Eligible for Deletion')}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {warehouse.usage.categories.map((cat) => {
                  const Icon = categoryIconMap[cat.key]
                  return (
                    <div
                      key={cat.key}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121824] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Icon className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                            {getCategoryLabel(cat.key)}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                          {cat.count}
                        </span>
                      </div>

                      {cat.items.length > 0 && (
                        <div className="space-y-0.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                          {cat.items.map((item) => (
                            <div
                              key={item.key}
                              className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400"
                            >
                              <span className="truncate">{getItemLabel(item.key)}</span>
                              <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                                {item.count}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {warehouse.deletedAt && (
              <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>
                  {t('lookups.pages.warehouses.deletedAuditBanner', 'Soft-deleted on')}{' '}
                  {new Date(warehouse.deletedAt).toLocaleString()}
                  {warehouse.deletedByEmployeeName ? ` (${warehouse.deletedByEmployeeName})` : ''}
                </span>
              </div>
            )}

            {/* Timestamps */}
            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {t('common.createdAt', 'Created')}: {new Date(warehouse.createdAt).toLocaleString()}
              </span>
              <span>
                {t('common.updatedAt', 'Updated')}: {new Date(warehouse.updatedAt).toLocaleString()}
              </span>
            </div>
          </div>
        ) : null}

        <DialogFooter className="flex flex-wrap items-center justify-between sm:justify-between gap-2 w-full pt-2 border-t border-slate-200 dark:border-slate-800">
          <Button variant="outline" size="sm" onClick={onClose}>
            {t('common.close', 'Close')}
          </Button>

          {warehouse && !warehouse.deletedAt && (
            <div className="flex items-center gap-2">
              {canDelete && onOpenDelete && (
                <Button
                  variant="outline"
                  size="sm"
                  className="border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 gap-1.5"
                  onClick={() => {
                    onClose()
                    onOpenDelete(warehouse)
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t('lookups.pages.warehouses.deleteAction', 'Delete')}
                </Button>
              )}

              {canUpdate && onOpenEdit && (
                <Button
                  variant="default"
                  size="sm"
                  className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold gap-1.5"
                  onClick={() => {
                    onClose()
                    onOpenEdit(warehouse)
                  }}
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  {t('lookups.pages.warehouses.editAction', 'Edit Warehouse')}
                </Button>
              )}
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
