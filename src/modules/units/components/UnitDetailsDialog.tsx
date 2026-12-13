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
  Scale,
  Star,
  Edit2,
  Loader2,
  Lock,
  CheckCircle2,
  Calendar,
  Boxes,
  ArrowLeftRight,
  ShoppingCart,
  Receipt,
  Truck,
} from 'lucide-react'
import { useUnitDetail } from '../hooks/useUnitsOfMeasure'
import type { UnitOfMeasureDetailDTO, UnitUsageCategoryKey } from '../types/units.types'

interface UnitDetailsDialogProps {
  isOpen: boolean
  onClose: () => void
  unitId: string | null
  canEdit?: boolean
  onOpenEdit?: (unit: UnitOfMeasureDetailDTO) => void
}

const categoryIconMap: Record<
  UnitUsageCategoryKey,
  React.ComponentType<{ className?: string }>
> = {
  catalog_products: Boxes,
  inventory_transfers: ArrowLeftRight,
  purchasing: ShoppingCart,
  sales_pricing: Receipt,
  fulfillment_returns: Truck,
}

export const UnitDetailsDialog: React.FC<UnitDetailsDialogProps> = ({
  isOpen,
  onClose,
  unitId,
  canEdit = false,
  onOpenEdit,
}) => {
  const { t } = useTranslation()
  const { data: unit, isLoading, error } = useUnitDetail(unitId, isOpen)

  const getCategoryLabel = (key: UnitUsageCategoryKey) => {
    switch (key) {
      case 'catalog_products':
        return t('lookups.pages.units.usageCategories.catalog_products', 'Catalog & Products')
      case 'inventory_transfers':
        return t('lookups.pages.units.usageCategories.inventory_transfers', 'Inventory & Transfers')
      case 'purchasing':
        return t('lookups.pages.units.usageCategories.purchasing', 'Purchasing & Receiving')
      case 'sales_pricing':
        return t('lookups.pages.units.usageCategories.sales_pricing', 'Sales, POS & Pricing')
      case 'fulfillment_returns':
        return t('lookups.pages.units.usageCategories.fulfillment_returns', 'Fulfillment & Returns')
    }
  }

  const getItemLabel = (key: string) =>
    t(`lookups.pages.units.usageItems.${key}`, key)

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-amber-500" />
            <DialogTitle className="text-lg font-bold">
              {unit?.name || t('lookups.pages.units.detailsTitle', 'Unit of Measure Details')}
            </DialogTitle>
          </div>
          <DialogDescription>
            {t(
              'lookups.pages.units.detailsDesc',
              'Unit specification, conversion ratio, display precision, and live ERP dependency summary.'
            )}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <Loader2 className="h-8 w-8 animate-spin text-primary-text mb-2" />
            <p className="text-sm font-medium">
              {t('common.loading', 'Loading...')}
            </p>
          </div>
        ) : error ? (
          <div className="p-4 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-sm">
            {(error as Error)?.message || t('lookups.pages.units.errLoadDetail', 'Failed to load unit details')}
          </div>
        ) : unit ? (
          <div className="space-y-5 py-2">
            {/* Header Highlights */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-muted border border-border">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400">
                    {unit.code}
                  </span>
                  {unit.symbol && (
                    <Badge variant="outline" className="font-mono text-xs">
                      {unit.symbol}
                    </Badge>
                  )}
                  <Badge variant="outline" className="text-xs">
                    {unit.categoryName}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t('lookups.pages.units.unitId', 'Unit ID')}: {unit.id}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {unit.isBaseUnit ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
                    <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                    {t('lookups.pages.units.baseUnitBadge', 'BASE UNIT (1.0)')}
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-secondary text-foreground border border-border">
                    x {unit.factorToBase}
                  </span>
                )}

                <Badge
                  className={
                    unit.isActive
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                      : 'bg-slate-500/15 text-muted-foreground border-slate-500/30'
                  }
                >
                  {unit.isActive
                    ? t('lookups.table.active', 'Active')
                    : t('lookups.table.inactive', 'Inactive')}
                </Badge>
              </div>
            </div>

            {/* Specifications Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="p-3 rounded-lg border border-border space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  {t('lookups.pages.units.fieldCategory', 'Measurement Category')}
                </span>
                <p className="font-semibold text-foreground">
                  {unit.categoryName}{' '}
                  <span className="font-mono text-muted-foreground">({unit.categoryCode})</span>
                </p>
              </div>

              <div className="p-3 rounded-lg border border-border space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  {t('lookups.pages.units.colPrecision', 'Precision')}
                </span>
                <p className="font-mono font-semibold text-foreground">
                  {unit.decimalPlaces} {t('lookups.pages.units.decimals', 'decimals')}
                </p>
              </div>

              <div className="p-3 rounded-lg border border-border space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  {t('lookups.pages.units.createdAt', 'Created')}
                </span>
                <p className="font-mono text-foreground">
                  {new Date(unit.createdAt).toLocaleString()}
                </p>
              </div>

              <div className="p-3 rounded-lg border border-border space-y-1">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  {t('lookups.pages.units.updatedAt', 'Last Updated')}
                </span>
                <p className="font-mono text-foreground">
                  {new Date(unit.updatedAt).toLocaleString()}
                </p>
              </div>
            </div>

            {/* Live ERP Dependency Summary */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  {t('lookups.pages.units.usageTitle', 'ERP Dependency & Usage Summary')}
                </h4>
                <span className="text-[11px] font-mono font-semibold text-muted-foreground">
                  {t('lookups.pages.units.usageTotal', '{{count}} references', {
                    count: unit.usage.totalReferences,
                  })}
                </span>
              </div>

              {unit.usage.isUsed ? (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs">
                    <Lock className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                    <p>
                      {t(
                        'lookups.pages.units.usageLockedNotice',
                        'This unit is actively referenced in {{count}} ERP record(s). Category, code, base unit flag, and conversion factor are locked when editing to preserve historical accuracy.',
                        { count: unit.usage.totalReferences }
                      )}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {unit.usage.categories.map((cat) => {
                      const Icon = categoryIconMap[cat.key]
                      return (
                        <div
                          key={cat.key}
                          className="p-3 rounded-lg border border-border bg-card space-y-2"
                        >
                          <div className="flex items-center justify-between text-xs font-semibold text-foreground">
                            <span className="flex items-center gap-1.5">
                              <Icon className="h-3.5 w-3.5 text-amber-500" />
                              {getCategoryLabel(cat.key)}
                            </span>
                            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-muted">
                              {cat.total}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {cat.items.map((item) => (
                              <span
                                key={item.key}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-secondary text-muted-foreground"
                              >
                                <span>{getItemLabel(item.key)}:</span>
                                <strong className="font-mono text-foreground">{item.count}</strong>
                              </span>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <p>
                    {t(
                      'lookups.pages.units.usageUnusedNotice',
                      'Not yet referenced by any products or transactions. All fields—including code, category, and conversion factor—can be edited.'
                    )}
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : null}

        <DialogFooter className="gap-2 pt-3 border-t border-border">
          <Button type="button" variant="outline" size="sm" onClick={onClose} className="text-xs">
            {t('lookups.pages.units.close', 'Close')}
          </Button>
          {canEdit && unit && onOpenEdit && (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onClose()
                onOpenEdit(unit)
              }}
              className="text-xs gap-1.5"
            >
              <Edit2 className="h-3.5 w-3.5" />
              <span>{t('lookups.pages.units.editUnitBtn', 'Edit Unit')}</span>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
