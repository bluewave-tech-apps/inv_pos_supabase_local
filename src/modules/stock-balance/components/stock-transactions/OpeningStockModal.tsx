/**
 * Opening Stock Balance Initialization Wizard Modal
 * Feature: 007-stock-balance-engine (US1 / T014)
 * Enhanced with:
 * - Virtualized Product Item Search with Category Filter Pills and Instant Cancel
 * - Warehouse-Scoped Searchable Location Combobox
 * - Interactive Row Validation preventing row additions when incomplete
 * - Duplicate Line Detection (Item + Location + Status)
 */

import React, { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2, PackagePlus, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import { formatLocaleNumber } from '@/lib/i18n/format'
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
import { postOpeningStockServerFn } from '../../api/stock-transactions.server'
import { VirtualItemCombobox } from '../common/VirtualItemCombobox'
import { WarehouseLocationCombobox } from '../common/WarehouseLocationCombobox'
import type { StockStatus } from '../../types/stock-balance.types'
import { invalidateStockQueries } from '../../utils/invalidate-stock-queries'
import { cn } from '@/lib/utils'

interface OpeningStockLineState {
  id: string
  inventoryItemId: string
  inventoryCode: string
  locationId: string
  stockStatus: StockStatus
  quantity: string
  unitCost: string
  notes: string
}

interface RowErrorState {
  inventoryItemId?: boolean
  quantity?: boolean
}

interface OpeningStockModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
  warehouses?: Array<{ id: string; name: string; warehouseCode: string }>
}

const INITIAL_OPENING_LINE = (): OpeningStockLineState => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  inventoryItemId: '',
  inventoryCode: '',
  locationId: '',
  stockStatus: 'AVAILABLE',
  quantity: '',
  unitCost: '',
  notes: '',
})

export function OpeningStockModal({
  isOpen,
  onClose,
  onSuccess,
  warehouses = [],
}: OpeningStockModalProps) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const [warehouseId, setWarehouseId] = useState<string>('')
  const [generalNotes, setGeneralNotes] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [rowErrors, setRowErrors] = useState<Record<string, RowErrorState>>({})
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [lines, setLines] = useState<OpeningStockLineState[]>(() => [INITIAL_OPENING_LINE()])

  useEffect(() => {
    if (!isOpen) {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current)
        closeTimerRef.current = null
      }
      setWarehouseId('')
      setGeneralNotes('')
      setErrorMessage(null)
      setSuccessMessage(null)
      setRowErrors({})
      setLines([INITIAL_OPENING_LINE()])
    }
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current)
        closeTimerRef.current = null
      }
    }
  }, [isOpen])

  const handleWarehouseChange = (nextWarehouseId: string) => {
    setWarehouseId(nextWarehouseId)
    setErrorMessage(null)
    setLines((prev) => prev.map((l) => ({ ...l, locationId: '' })))
  }

  const validateLine = (line: OpeningStockLineState): { isValid: boolean; errors: RowErrorState; reason?: string } => {
    const errors: RowErrorState = {}
    if (!line.inventoryItemId.trim()) {
      errors.inventoryItemId = true
    }
    const qty = parseFloat(line.quantity)
    if (!line.quantity || isNaN(qty) || qty <= 0) {
      errors.quantity = true
    }
    const isValid = !errors.inventoryItemId && !errors.quantity
    let reason: string | undefined
    if (errors.inventoryItemId && errors.quantity) {
      reason = t(
        'stockBalance.transactions.openingModal.validationItemQty',
        'Please select a product item and specify a quantity (> 0).'
      )
    } else if (errors.inventoryItemId) {
      reason = t('stockBalance.transactions.openingModal.validationItem', 'Please select an inventory item.')
    } else if (errors.quantity) {
      reason = t(
        'stockBalance.transactions.openingModal.validationQtyPositive',
        'Quantity must be greater than zero.'
      )
    }
    return { isValid, errors, reason }
  }

  const addLine = () => {
    // 1. Validate the current (last) row
    const lastLine = lines[lines.length - 1]
    if (lastLine) {
      const { isValid, errors, reason } = validateLine(lastLine)
      if (!isValid) {
        setRowErrors((prev) => ({ ...prev, [lastLine.id]: errors }))
        setErrorMessage(
          t('stockBalance.transactions.openingModal.validationCannotAdd', {
            row: formatLocaleNumber(lines.length, i18n.language),
            reason: reason ?? '',
          })
        )
        return
      }
    }

    // 2. Check for duplicate line combinations (Item + Location + Status)
    const seen = new Set<string>()
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]
      const key = `${l.inventoryItemId}::${l.locationId || 'DEFAULT'}::${l.stockStatus}`
      if (seen.has(key)) {
        setErrorMessage(
          t('stockBalance.transactions.openingModal.validationDuplicateAdd', {
            row: formatLocaleNumber(i + 1, i18n.language),
          })
        )
        return
      }
      seen.add(key)
    }

    // Clear existing error and append new line
    setErrorMessage(null)
    setLines((prev) => [...prev, INITIAL_OPENING_LINE()])
  }

  const removeLine = (id: string) => {
    if (lines.length <= 1) return
    setLines((prev) => prev.filter((l) => l.id !== id))
    setRowErrors((prev) => {
      const copy = { ...prev }
      delete copy[id]
      return copy
    })
    setErrorMessage(null)
  }

  const updateLine = (id: string, field: keyof OpeningStockLineState, value: string) => {
    setLines((prev) =>
      prev.map((l) => (l.id === id ? { ...l, [field]: value } : l))
    )

    // Clear row error if field resolved
    setRowErrors((prev) => {
      if (!prev[id]) return prev
      const updated = { ...prev[id] }
      if (field === 'inventoryItemId' && value.trim()) {
        delete updated.inventoryItemId
      }
      if (field === 'quantity' && parseFloat(value) > 0) {
        delete updated.quantity
      }
      if (Object.keys(updated).length === 0) {
        const copy = { ...prev }
        delete copy[id]
        return copy
      }
      return { ...prev, [id]: updated }
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)

    if (!warehouseId) {
      setErrorMessage(
        t('stockBalance.transactions.openingModal.validationSelectWh', 'Please select a target warehouse.')
      )
      return
    }

    // Validate all rows
    const newErrors: Record<string, RowErrorState> = {}
    let firstInvalidReason: string | null = null

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const { isValid, errors, reason } = validateLine(line)
      if (!isValid) {
        newErrors[line.id] = errors
        if (!firstInvalidReason) {
          firstInvalidReason = t('stockBalance.transactions.openingModal.validationRowInvalid', {
            row: formatLocaleNumber(i + 1, i18n.language),
            reason: reason ?? '',
          })
        }
      }
    }

    if (firstInvalidReason) {
      setRowErrors(newErrors)
      setErrorMessage(firstInvalidReason)
      return
    }

    // Check duplicate combinations
    const seen = new Set<string>()
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]
      const key = `${l.inventoryItemId}::${l.locationId || 'DEFAULT'}::${l.stockStatus}`
      if (seen.has(key)) {
        setErrorMessage(
          t('stockBalance.transactions.openingModal.validationDuplicateSubmit', {
            row: formatLocaleNumber(i + 1, i18n.language),
          })
        )
        return
      }
      seen.add(key)
    }

    setIsSubmitting(true)
    try {
      const res = await postOpeningStockServerFn({
        data: {
          warehouseId,
          notes:
            generalNotes ||
            t('stockBalance.transactions.openingModal.defaultNotes', 'Opening balance baseline onboarding'),
          lines: lines.map((l) => ({
            inventoryItemId: l.inventoryItemId,
            locationId: l.locationId || undefined,
            stockStatus: l.stockStatus,
            quantity: l.quantity,
            unitCost: l.unitCost || undefined,
            notes: l.notes || undefined,
          })),
        },
      })

      if (res.success) {
        await invalidateStockQueries(queryClient)
        setSuccessMessage(
          t('stockBalance.transactions.openingModal.successToast', {
            number: res.transactionNumber,
          })
        )
        closeTimerRef.current = setTimeout(() => {
          onSuccess?.()
          onClose()
        }, 1500)
      }
    } catch (err: any) {
      setErrorMessage(
        err?.message ||
          t('stockBalance.transactions.openingModal.errorFailed', 'Failed to post opening stock balance.')
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="max-w-5xl max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <PackagePlus className="w-6 h-6 text-primary" />
            <DialogTitle>
              {t('stockBalance.transactions.openingModal.title', 'Opening Stock Balance Onboarding')}
            </DialogTitle>
          </div>
          <DialogDescription>
            {t(
              'stockBalance.transactions.openingModal.description',
              'Record verified baseline on-hand stock quantities for warehouses and bins. Creates immutable ledger entries.'
            )}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {errorMessage && (
            <div className="flex items-center gap-2 p-3 text-sm text-red-800 bg-red-50 dark:bg-red-950/40 dark:text-red-300 border border-red-200 dark:border-red-900/50 rounded-md">
              <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-600 dark:text-red-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="flex items-center gap-2 p-3 text-sm text-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/50 rounded-md">
              <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Header configuration */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="warehouse-select">
                {t('stockBalance.transactions.openingModal.warehouseLabel', 'Warehouse')} *
              </Label>
              <select
                id="warehouse-select"
                className="w-full mt-1.5 px-3 py-2 border rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                value={warehouseId}
                onChange={(e) => handleWarehouseChange(e.target.value)}
                required
              >
                <option value="">
                  {t('stockBalance.transactions.openingModal.selectWarehouse', 'Select Target Warehouse...')}
                </option>
                {warehouses.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name} ({wh.warehouseCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="general-notes">
                {t('stockBalance.transactions.openingModal.notesLabel', 'Transaction Notes')}
              </Label>
              <Input
                id="general-notes"
                placeholder={t(
                  'stockBalance.transactions.openingModal.notesPlaceholder',
                  'e.g. FY2026 ERP Migration Initial Stock Count'
                )}
                value={generalNotes}
                onChange={(e) => setGeneralNotes(e.target.value)}
                className="mt-1.5"
              />
            </div>
          </div>

          {/* Multi-line items table */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold">
                  {t('stockBalance.transactions.openingModal.linesTitle', 'Inventory Line Items')}
                </h4>
                <p className="text-xs text-muted-foreground">
                  {t(
                    'stockBalance.transactions.openingModal.linesHint',
                    'Select product, optional location, status, and baseline on-hand quantity.'
                  )}
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={addLine}>
                <Plus className="w-4 h-4 me-1" />
                {t('stockBalance.transactions.openingModal.addLine', 'Add Item')}
              </Button>
            </div>

            <div className="border rounded-md overflow-visible">
              <table className="w-full text-start text-sm">
                <thead className="bg-muted text-muted-foreground text-xs uppercase font-medium">
                  <tr>
                    <th className="p-2.5 min-w-[280px]">
                      {t('stockBalance.transactions.openingModal.productHeader', 'Product (Item ID) *')}
                    </th>
                    <th className="p-2.5 min-w-[190px]">
                      {t('stockBalance.transactions.openingModal.locationHeader', 'Location ID')}
                    </th>
                    <th className="p-2.5 w-32">
                      {t('stockBalance.transactions.openingModal.statusHeader', 'Status')}
                    </th>
                    <th className="p-2.5 w-28">
                      {t('stockBalance.transactions.openingModal.quantityHeader', 'Quantity *')}
                    </th>
                    <th className="p-2.5 w-28">
                      {t('stockBalance.transactions.openingModal.unitCostHeader', 'Unit Cost')}
                    </th>
                    <th className="p-2.5 min-w-[140px]">
                      {t('stockBalance.transactions.openingModal.notesHeader', 'Notes')}
                    </th>
                    <th className="p-2.5 w-12 text-center">
                      {t('stockBalance.transactions.openingModal.actionHeader', 'Action')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {lines.map((line) => (
                    <tr key={line.id} className="hover:bg-muted/20">
                      {/* Product Selector with Virtual Scroll & Category Chips */}
                      <td className="p-2">
                        <VirtualItemCombobox
                          value={line.inventoryItemId}
                          error={rowErrors[line.id]?.inventoryItemId}
                          placeholder={t(
                            'stockBalance.transactions.openingModal.selectProduct',
                            'Select Product (Item ID)...'
                          )}
                          onChange={(val, item) => {
                            updateLine(line.id, 'inventoryItemId', val)
                            if (item) {
                              updateLine(line.id, 'inventoryCode', item.inventoryCode)
                            }
                          }}
                        />
                      </td>

                      {/* Location Selector filtered by selected warehouse */}
                      <td className="p-2">
                        <WarehouseLocationCombobox
                          value={line.locationId}
                          warehouseId={warehouseId}
                          disabled={!warehouseId}
                          placeholder={
                            warehouseId
                              ? t('stockBalance.transactions.openingModal.selectBin', 'Optional Bin / Loc')
                              : t(
                                  'stockBalance.transactions.openingModal.selectWarehouseFirst',
                                  'Select warehouse'
                                )
                          }
                          onChange={(val) => updateLine(line.id, 'locationId', val)}
                        />
                      </td>

                      {/* Stock Status */}
                      <td className="p-2">
                        <select
                          className="w-full h-8 px-2 border rounded-md bg-background text-xs"
                          value={line.stockStatus}
                          onChange={(e) =>
                            updateLine(line.id, 'stockStatus', e.target.value as StockStatus)
                          }
                        >
                          <option value="AVAILABLE">{t('stockBalance.statuses.AVAILABLE', 'Available')}</option>
                          <option value="QUARANTINED">{t('stockBalance.statuses.QUARANTINED', 'Quarantined')}</option>
                          <option value="DAMAGED">{t('stockBalance.statuses.DAMAGED', 'Damaged')}</option>
                          <option value="BLOCKED">{t('stockBalance.statuses.BLOCKED', 'Blocked')}</option>
                        </select>
                      </td>

                      {/* Quantity */}
                      <td className="p-2">
                        <Input
                          type="number"
                          step="0.0001"
                          min="0.0001"
                          placeholder="100.0000"
                          value={line.quantity}
                          onChange={(e) => updateLine(line.id, 'quantity', e.target.value)}
                          dir="ltr"
                          required
                          className={cn(
                            'h-8 text-xs font-mono',
                            rowErrors[line.id]?.quantity &&
                              'border-destructive ring-1 ring-destructive focus:ring-destructive'
                          )}
                        />
                      </td>

                      {/* Unit Cost */}
                      <td className="p-2">
                        <Input
                          type="number"
                          step="0.0001"
                          min="0"
                          placeholder="0.0000"
                          value={line.unitCost}
                          onChange={(e) => updateLine(line.id, 'unitCost', e.target.value)}
                          dir="ltr"
                          className="h-8 text-xs font-mono"
                        />
                      </td>

                      {/* Notes */}
                      <td className="p-2">
                        <Input
                          placeholder={t(
                            'stockBalance.transactions.openingModal.lineNotesPlaceholder',
                            'Line notes...'
                          )}
                          value={line.notes}
                          onChange={(e) => updateLine(line.id, 'notes', e.target.value)}
                          className="h-8 text-xs"
                        />
                      </td>

                      {/* Action */}
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeLine(line.id)}
                          disabled={lines.length <= 1}
                          className="text-muted-foreground hover:text-red-600 disabled:opacity-30 transition-colors p-1"
                          title={t('stockBalance.transactions.openingModal.removeLine', 'Remove Line')}
                          aria-label={t('stockBalance.transactions.openingModal.removeLine', 'Remove Line')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <DialogFooter className="flex justify-between items-center sm:justify-between pt-4 border-t">
            <div className="text-xs text-muted-foreground">
              {t('stockBalance.transactions.openingModal.totalLinesLabel', 'Total lines:')}{' '}
              <span className="font-semibold text-foreground">
                {formatLocaleNumber(lines.length, i18n.language)}
              </span>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                {t('stockBalance.transactions.openingModal.cancel', 'Cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
                {t('stockBalance.transactions.openingModal.submit', 'Post Opening Balance')}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
