/**
 * Default Sources Selector UI Component
 * Feature: 005-store-warehouse-assignment
 */

import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  Sparkles,
  ShoppingCart,
  Truck,
  RotateCcw,
  Check,
  AlertCircle,
  AlertTriangle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import type {
  StoreWarehouseAssignmentDTO,
  SetDefaultSourcesInput,
} from '../types/store-warehouse.types'

export interface DefaultSourcesSelectorProps {
  storeId: string
  assignments: StoreWarehouseAssignmentDTO[]
  onSaveDefaults: (data: SetDefaultSourcesInput) => Promise<void>
  isLoading?: boolean
  canManageSources?: boolean
}

export const DefaultSourcesSelector: React.FC<DefaultSourcesSelectorProps> = ({
  storeId,
  assignments,
  onSaveDefaults,
  isLoading = false,
  canManageSources = true,
}) => {
  const { t } = useTranslation('stores')
  const currentSalesDefault = assignments.find((a) => a.isDefaultSalesSource)?.warehouseId || ''
  const currentFulfillmentDefault = assignments.find((a) => a.isDefaultFulfillmentSource)?.warehouseId || ''
  const currentReplenishmentDefault = assignments.find((a) => a.isDefaultReplenishmentSource)?.warehouseId || ''

  const [salesWhId, setSalesWhId] = useState(currentSalesDefault)
  const [fulfillmentWhId, setFulfillmentWhId] = useState(currentFulfillmentDefault)
  const [replenishmentWhId, setReplenishmentWhId] = useState(currentReplenishmentDefault)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    setSalesWhId(currentSalesDefault)
    setFulfillmentWhId(currentFulfillmentDefault)
    setReplenishmentWhId(currentReplenishmentDefault)
  }, [currentSalesDefault, currentFulfillmentDefault, currentReplenishmentDefault])

  // Eligible warehouses per function
  const sellableWarehouses = assignments.filter((a) => a.canSell && a.approvalStatus === 'APPROVED' && a.isActive)
  const fulfillableWarehouses = assignments.filter((a) => a.canFulfill && a.approvalStatus === 'APPROVED' && a.isActive)
  const replenishableWarehouses = assignments.filter((a) => a.canReplenish && a.approvalStatus === 'APPROVED' && a.isActive)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canManageSources) return
    setIsSubmitting(true)
    setSuccessMessage(false)
    setErrorMessage(null)
    try {
      await onSaveDefaults({
        storeId,
        defaultSalesWarehouseId: salesWhId || undefined,
        defaultFulfillmentWarehouseId: fulfillmentWhId || undefined,
        defaultReplenishmentWarehouseId: replenishmentWhId || undefined,
      })
      setSuccessMessage(true)
      toast.success(t('defaults.updatedToast'))
      setTimeout(() => setSuccessMessage(false), 3000)
    } catch (err: any) {
      const msg = err?.message || t('defaults.saveFailed', 'Failed to update default operational sources')
      setErrorMessage(msg)
      toast.error(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSave} className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 space-y-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-amber-500" />
            {t('defaults.title')}
          </h4>
          <p className="text-xs text-zinc-500 mt-0.5">
            {t('defaults.subtitle')}
          </p>
        </div>

        {successMessage && (
          <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
            <Check className="h-3.5 w-3.5" />
            {t('defaults.updatedToast')}
          </span>
        )}
      </div>

      {errorMessage && (
        <div className="flex items-start gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Default Sales Warehouse */}
        <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/30 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
            <ShoppingCart className="h-4 w-4" />
            <span>{t('routing.defaultSales')}</span>
          </div>
          <p className="text-[11px] text-zinc-500">
            {t('defaults.salesDesc')}
          </p>
          <select
            disabled={!canManageSources}
            value={salesWhId}
            onChange={(e) => setSalesWhId(e.target.value)}
            className="w-full h-9 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium disabled:opacity-50"
          >
            <option value="">{t('defaults.noDefault')}</option>
            {sellableWarehouses.map((a) => (
              <option key={a.warehouseId} value={a.warehouseId}>
                {a.warehouseCode} - {a.warehouseName}
              </option>
            ))}
          </select>
          {sellableWarehouses.length === 0 && (
            <p className="text-[10px] text-amber-600 flex items-center gap-1">
              <AlertCircle className="h-3 w-3" />
              {t('defaults.noSellableWarning')}
            </p>
          )}
        </div>

        {/* Default Fulfillment Warehouse */}
        <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/30 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-purple-700 dark:text-purple-400">
            <Truck className="h-4 w-4" />
            <span>{t('routing.defaultFulfillment')}</span>
          </div>
          <p className="text-[11px] text-zinc-500">
            {t('defaults.fulfillmentDesc')}
          </p>
          <select
            disabled={!canManageSources}
            value={fulfillmentWhId}
            onChange={(e) => setFulfillmentWhId(e.target.value)}
            className="w-full h-9 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium disabled:opacity-50"
          >
            <option value="">{t('defaults.noDefault')}</option>
            {fulfillableWarehouses.map((a) => (
              <option key={a.warehouseId} value={a.warehouseId}>
                {a.warehouseCode} - {a.warehouseName}
              </option>
            ))}
          </select>
        </div>

        {/* Default Replenishment Warehouse */}
        <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/30 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
            <RotateCcw className="h-4 w-4" />
            <span>{t('defaults.restockSource')}</span>
          </div>
          <p className="text-[11px] text-zinc-500">
            {t('defaults.restockDesc')}
          </p>
          <select
            disabled={!canManageSources}
            value={replenishmentWhId}
            onChange={(e) => setReplenishmentWhId(e.target.value)}
            className="w-full h-9 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium disabled:opacity-50"
          >
            <option value="">{t('defaults.noDefault')}</option>
            {replenishableWarehouses.map((a) => (
              <option key={a.warehouseId} value={a.warehouseId}>
                {a.warehouseCode} - {a.warehouseName}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <Button
          type="submit"
          size="sm"
          disabled={!canManageSources || isSubmitting || isLoading}
          className="gap-1.5"
        >
          <Check className="h-4 w-4" />
          {isSubmitting ? t('defaults.saving') : t('defaults.apply')}
        </Button>
      </div>
    </form>
  )
}

