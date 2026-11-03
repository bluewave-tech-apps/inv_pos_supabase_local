/**
 * Default Sources Selector UI Component
 * Feature: 005-store-warehouse-assignment
 */

import React, { useState } from 'react'
import {
  Sparkles,
  ShoppingCart,
  Truck,
  RotateCcw,
  Check,
  AlertCircle,
  Warehouse,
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
}

export const DefaultSourcesSelector: React.FC<DefaultSourcesSelectorProps> = ({
  storeId,
  assignments,
  onSaveDefaults,
  isLoading = false,
}) => {
  const currentSalesDefault = assignments.find((a) => a.isDefaultSalesSource)?.warehouseId || ''
  const currentFulfillmentDefault = assignments.find((a) => a.isDefaultFulfillmentSource)?.warehouseId || ''
  const currentReplenishmentDefault = assignments.find((a) => a.isDefaultReplenishmentSource)?.warehouseId || ''

  const [salesWhId, setSalesWhId] = useState(currentSalesDefault)
  const [fulfillmentWhId, setFulfillmentWhId] = useState(currentFulfillmentDefault)
  const [replenishmentWhId, setReplenishmentWhId] = useState(currentReplenishmentDefault)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState(false)

  // Eligible warehouses per function
  const sellableWarehouses = assignments.filter((a) => a.canSell && a.approvalStatus === 'APPROVED' && a.isActive)
  const fulfillableWarehouses = assignments.filter((a) => a.canFulfill && a.approvalStatus === 'APPROVED' && a.isActive)
  const replenishableWarehouses = assignments.filter((a) => a.canReplenish && a.approvalStatus === 'APPROVED' && a.isActive)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setSuccessMessage(false)
    try {
      await onSaveDefaults({
        storeId,
        defaultSalesWarehouseId: salesWhId || undefined,
        defaultFulfillmentWarehouseId: fulfillmentWhId || undefined,
        defaultReplenishmentWarehouseId: replenishmentWhId || undefined,
      })
      setSuccessMessage(true)
      setTimeout(() => setSuccessMessage(false), 3000)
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
            Default Operational Source Governance
          </h4>
          <p className="text-xs text-zinc-500 mt-0.5">
            Atomically designate primary facilities for POS sales, multi-channel fulfillment, and stock replenishment.
          </p>
        </div>

        {successMessage && (
          <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
            <Check className="h-3.5 w-3.5" />
            Defaults Updated!
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Default Sales Warehouse */}
        <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/30 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 dark:text-blue-400">
            <ShoppingCart className="h-4 w-4" />
            <span>Default Sales Source</span>
          </div>
          <p className="text-[11px] text-zinc-500">
            Primary inventory source deducted during retail checkout & direct POS orders.
          </p>
          <select
            value={salesWhId}
            onChange={(e) => setSalesWhId(e.target.value)}
            className="w-full h-9 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium"
          >
            <option value="">No Default Selected</option>
            {sellableWarehouses.map((a) => (
              <option key={a.warehouseId} value={a.warehouseId}>
                {a.warehouseCode} - {a.warehouseName}
              </option>
            ))}
          </select>
          {sellableWarehouses.length === 0 && (
            <p className="text-[10px] text-amber-600 flex items-center gap-1">
              <AlertCircle className="h-3 w-3" />
              No approved sellable warehouses linked.
            </p>
          )}
        </div>

        {/* Default Fulfillment Warehouse */}
        <div className="p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-800/30 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-purple-700 dark:text-purple-400">
            <Truck className="h-4 w-4" />
            <span>Default Fulfillment Source</span>
          </div>
          <p className="text-[11px] text-zinc-500">
            Default warehouse routed for online sales orders, split shipments, and customer delivery.
          </p>
          <select
            value={fulfillmentWhId}
            onChange={(e) => setFulfillmentWhId(e.target.value)}
            className="w-full h-9 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium"
          >
            <option value="">No Default Selected</option>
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
            <span>Default Restock Source</span>
          </div>
          <p className="text-[11px] text-zinc-500">
            Parent warehouse or hub automatically drafted on reorder point triggers.
          </p>
          <select
            value={replenishmentWhId}
            onChange={(e) => setReplenishmentWhId(e.target.value)}
            className="w-full h-9 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs font-medium"
          >
            <option value="">No Default Selected</option>
            {replenishableWarehouses.map((a) => (
              <option key={a.warehouseId} value={a.warehouseId}>
                {a.warehouseCode} - {a.warehouseName}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <Button type="submit" size="sm" disabled={isSubmitting || isLoading} className="gap-1.5">
          <Check className="h-4 w-4" />
          {isSubmitting ? 'Saving Defaults...' : 'Apply Default Operational Sources'}
        </Button>
      </div>
    </form>
  )
}

