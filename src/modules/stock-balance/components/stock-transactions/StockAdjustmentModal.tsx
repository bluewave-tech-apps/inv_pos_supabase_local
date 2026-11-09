/**
 * Stock Adjustment Modal Dialog Component
 * Feature: 007-stock-balance-engine (US3 / T027)
 * Enhanced with:
 * - Virtualized Product Item Search Combobox
 * - Warehouse-Scoped Searchable Location Combobox
 * - Visual Validation Feedback
 */

import React, { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { postStockTransactionServerFn } from '../../api/stock-transactions.server'
import { AlertCircle, CheckCircle2, Loader2, Sliders } from 'lucide-react'
import { VirtualItemCombobox } from '../common/VirtualItemCombobox'
import { WarehouseLocationCombobox } from '../common/WarehouseLocationCombobox'
import type { StockStatus, TransactionDirection } from '../../types/stock-balance.types'
import { cn } from '@/lib/utils'

interface StockAdjustmentModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
  warehouses?: Array<{ id: string; name: string; warehouseCode: string }>
  defaultWarehouseId?: string
  defaultInventoryItemId?: string
}

export function StockAdjustmentModal({
  isOpen,
  onClose,
  onSuccess,
  warehouses = [],
  defaultWarehouseId = '',
  defaultInventoryItemId = '',
}: StockAdjustmentModalProps) {
  const [warehouseId, setWarehouseId] = useState<string>(defaultWarehouseId)
  const [inventoryItemId, setInventoryItemId] = useState<string>(defaultInventoryItemId)
  const [locationId, setLocationId] = useState<string>('')
  const [direction, setDirection] = useState<TransactionDirection>('IN')
  const [stockStatus, setStockStatus] = useState<StockStatus>('AVAILABLE')
  const [quantity, setQuantity] = useState<string>('')
  const [reason, setReason] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [itemError, setItemError] = useState<boolean>(false)
  const [qtyError, setQtyError] = useState<boolean>(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)
    setItemError(false)
    setQtyError(false)

    if (!warehouseId) {
      setErrorMessage('Please select a warehouse.')
      return
    }
    if (!inventoryItemId.trim()) {
      setItemError(true)
      setErrorMessage('Please select an Inventory Product Item.')
      return
    }
    const qtyNum = parseFloat(quantity)
    if (!qtyNum || qtyNum <= 0) {
      setQtyError(true)
      setErrorMessage('Quantity must be greater than zero.')
      return
    }
    if (!reason.trim()) {
      setErrorMessage('Please enter an adjustment reason or notes.')
      return
    }

    setIsSubmitting(true)
    try {
      const idempotencyKey = `idemp-adj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const res = await postStockTransactionServerFn({
        data: {
          companyId: '1',
          warehouseId,
          transactionType: 'STOCK_ADJUSTMENT',
          idempotencyKey,
          notes: reason || 'Manual stock adjustment',
          lines: [
            {
              inventoryItemId,
              warehouseId,
              locationId: locationId || undefined,
              stockStatus,
              quantity,
              direction,
              notes: reason,
            },
          ],
        },
      })

      if (res.success) {
        setSuccessMessage(`Adjustment posted! Transaction #${res.transactionNumber}`)
        setTimeout(() => {
          onSuccess?.()
          onClose()
        }, 1500)
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to post stock adjustment.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-primary" />
            <DialogTitle>Stock Adjustment</DialogTitle>
          </div>
          <DialogDescription>
            Record manual stock variance (shrinkage, damage, physical count alignment).
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {errorMessage && (
            <div className="flex items-center gap-2 p-2.5 text-xs text-red-800 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-md">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-600 dark:text-red-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="flex items-center gap-2 p-2.5 text-xs text-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 rounded-md">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Warehouse Selector */}
          <div>
            <Label htmlFor="adj-warehouse">Warehouse *</Label>
            <select
              id="adj-warehouse"
              className="w-full mt-1 px-3 py-2 border rounded-md bg-background text-xs"
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              required
            >
              <option value="">Select Warehouse...</option>
              {warehouses.map((wh) => (
                <option key={wh.id} value={wh.id}>
                  {wh.name} ({wh.warehouseCode})
                </option>
              ))}
            </select>
          </div>

          {/* Product Selector with Virtual Scrolling */}
          <div>
            <Label htmlFor="adj-item">Inventory Item *</Label>
            <div className="mt-1">
              <VirtualItemCombobox
                value={inventoryItemId}
                error={itemError}
                placeholder="Search and select product item..."
                onChange={(val) => {
                  setInventoryItemId(val)
                  if (val) setItemError(false)
                }}
              />
            </div>
          </div>

          {/* Location Selector (Optional) */}
          <div>
            <Label htmlFor="adj-location">Location / Bin (Optional)</Label>
            <div className="mt-1">
              <WarehouseLocationCombobox
                value={locationId}
                warehouseId={warehouseId}
                placeholder={warehouseId ? 'Optional Bin / Location' : 'Select warehouse first'}
                onChange={(val) => setLocationId(val)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="adj-dir">Adjustment Type *</Label>
              <select
                id="adj-dir"
                className="w-full mt-1 px-3 py-2 border rounded-md bg-background text-xs"
                value={direction}
                onChange={(e) => setDirection(e.target.value as TransactionDirection)}
              >
                <option value="IN">Stock Increase (+ IN)</option>
                <option value="OUT">Stock Decrease (- OUT)</option>
              </select>
            </div>

            <div>
              <Label htmlFor="adj-status">Stock Status *</Label>
              <select
                id="adj-status"
                className="w-full mt-1 px-3 py-2 border rounded-md bg-background text-xs"
                value={stockStatus}
                onChange={(e) => setStockStatus(e.target.value as StockStatus)}
              >
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="DAMAGED">DAMAGED</option>
                <option value="QUARANTINED">QUARANTINED</option>
                <option value="BLOCKED">BLOCKED</option>
              </select>
            </div>
          </div>

          <div>
            <Label htmlFor="adj-qty">Adjustment Quantity *</Label>
            <Input
              id="adj-qty"
              type="number"
              step="0.0001"
              min="0.0001"
              placeholder="e.g. 5.0000"
              value={quantity}
              onChange={(e) => {
                setQuantity(e.target.value)
                if (parseFloat(e.target.value) > 0) setQtyError(false)
              }}
              required
              className={cn(
                'mt-1 text-xs font-mono',
                qtyError && 'border-destructive ring-1 ring-destructive'
              )}
            />
          </div>

          <div>
            <Label htmlFor="adj-reason">Reason / Notes *</Label>
            <Input
              id="adj-reason"
              placeholder="e.g. Broken packaging discovered during shelf inspection"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              className="mt-1 text-xs"
            />
          </div>

          <DialogFooter className="pt-3">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              Submit Adjustment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
