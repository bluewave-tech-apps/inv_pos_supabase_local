/**
 * Create Stock Reservation Modal Component
 * Feature: 007-stock-balance-engine (US4 / T033)
 * Enhanced with:
 * - Virtualized Product Item Search with Category Filter Pills and Instant Cancel
 * - Interactive Row Validation preventing row additions when incomplete
 * - Duplicate Line Guard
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
import { AlertCircle, BookmarkPlus, CheckCircle2, Loader2, Plus, Trash2 } from 'lucide-react'
import { createStockReservationServerFn } from '../../api/stock-reservations.server'
import { VirtualItemCombobox } from '../common/VirtualItemCombobox'
import type { ReservationReferenceType } from '../../types/stock-balance.types'
import { cn } from '@/lib/utils'

interface ReservationLineState {
  id: string
  inventoryItemId: string
  warehouseId: string
  quantityRequested: string
}

interface RowErrorState {
  inventoryItemId?: boolean
  warehouseId?: boolean
  quantityRequested?: boolean
}

interface CreateReservationModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
  warehouses?: Array<{ id: string; name: string; warehouseCode: string }>
}

export function CreateReservationModal({
  isOpen,
  onClose,
  onSuccess,
  warehouses = [],
}: CreateReservationModalProps) {
  const [referenceType, setReferenceType] = useState<ReservationReferenceType>('POS_ORDER')
  const [referenceId, setReferenceId] = useState<string>('')
  const [defaultWarehouseId, setDefaultWarehouseId] = useState<string>('')
  const [durationMinutes, setDurationMinutes] = useState<number>(60)
  const [notes, setNotes] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [rowErrors, setRowErrors] = useState<Record<string, RowErrorState>>({})

  const [lines, setLines] = useState<ReservationLineState[]>([
    {
      id: '1',
      inventoryItemId: '',
      warehouseId: '',
      quantityRequested: '',
    },
  ])

  const validateLine = (line: ReservationLineState): { isValid: boolean; errors: RowErrorState; reason?: string } => {
    const errors: RowErrorState = {}
    if (!line.inventoryItemId.trim()) {
      errors.inventoryItemId = true
    }
    const wh = line.warehouseId || defaultWarehouseId
    if (!wh) {
      errors.warehouseId = true
    }
    const qty = parseFloat(line.quantityRequested)
    if (!line.quantityRequested || isNaN(qty) || qty <= 0) {
      errors.quantityRequested = true
    }
    const isValid = !errors.inventoryItemId && !errors.warehouseId && !errors.quantityRequested
    let reason: string | undefined
    if (errors.inventoryItemId && errors.quantityRequested) {
      reason = 'Please select a product item and enter quantity (> 0).'
    } else if (errors.inventoryItemId) {
      reason = 'Please select an item to reserve.'
    } else if (errors.warehouseId) {
      reason = 'Please select a warehouse.'
    } else if (errors.quantityRequested) {
      reason = 'Quantity requested must be greater than zero.'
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
        setErrorMessage(`Cannot add item: Row #${lines.length} is incomplete. ${reason}`)
        return
      }
    }

    // 2. Check duplicate items for same warehouse
    const seen = new Set<string>()
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]
      const wh = l.warehouseId || defaultWarehouseId
      const key = `${l.inventoryItemId}::${wh}`
      if (seen.has(key)) {
        setErrorMessage(`Cannot add item: Duplicate item found at row #${i + 1} for the same warehouse.`)
        return
      }
      seen.add(key)
    }

    setErrorMessage(null)
    setLines((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        inventoryItemId: '',
        warehouseId: defaultWarehouseId,
        quantityRequested: '',
      },
    ])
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

  const updateLine = (id: string, field: keyof ReservationLineState, val: string) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, [field]: val } : l)))

    // Clear row error if field resolved
    setRowErrors((prev) => {
      if (!prev[id]) return prev
      const updated = { ...prev[id] }
      if (field === 'inventoryItemId' && val.trim()) {
        delete updated.inventoryItemId
      }
      if (field === 'warehouseId' && val.trim()) {
        delete updated.warehouseId
      }
      if (field === 'quantityRequested' && parseFloat(val) > 0) {
        delete updated.quantityRequested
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

    // Validate all rows
    const newErrors: Record<string, RowErrorState> = {}
    let firstInvalidReason: string | null = null

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const { isValid, errors, reason } = validateLine(line)
      if (!isValid) {
        newErrors[line.id] = errors
        if (!firstInvalidReason) {
          firstInvalidReason = `Row #${i + 1} is invalid: ${reason}`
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
      const wh = l.warehouseId || defaultWarehouseId
      const key = `${l.inventoryItemId}::${wh}`
      if (seen.has(key)) {
        setErrorMessage(`Duplicate item combination found at row #${i + 1}. Please combine quantities.`)
        return
      }
      seen.add(key)
    }

    const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000).toISOString()

    setIsSubmitting(true)
    try {
      const res = await createStockReservationServerFn({
        data: {
          companyId: '1',
          referenceType,
          referenceId: referenceId || undefined,
          expiresAt,
          notes: notes || undefined,
          lines: lines.map((l) => ({
            inventoryItemId: l.inventoryItemId,
            warehouseId: l.warehouseId || defaultWarehouseId,
            quantityRequested: l.quantityRequested,
          })),
        },
      })

      if (res.id) {
        setSuccessMessage(`Reservation created! #${res.reservationNumber}`)
        setTimeout(() => {
          onSuccess?.()
          onClose()
        }, 1200)
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to create stock reservation.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <BookmarkPlus className="w-5 h-5 text-primary" />
            <DialogTitle>Create Stock Reservation</DialogTitle>
          </div>
          <DialogDescription>
            Allocate inventory to an active sales, POS, or transfer order without immediate on-hand deduction.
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="res-ref-type">Reference Type *</Label>
              <select
                id="res-ref-type"
                className="w-full mt-1 px-3 py-2 border rounded-md bg-background text-xs"
                value={referenceType}
                onChange={(e) => setReferenceType(e.target.value as ReservationReferenceType)}
              >
                <option value="POS_ORDER">POS Order</option>
                <option value="SALES_ORDER">Sales Order</option>
                <option value="TRANSFER_ORDER">Transfer Order</option>
                <option value="MANUAL">Manual Hold</option>
              </select>
            </div>

            <div>
              <Label htmlFor="res-ref-id">Reference Number</Label>
              <Input
                id="res-ref-id"
                placeholder="e.g. POS-9821 or SO-2026-001"
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value)}
                className="mt-1 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="res-wh">Default Warehouse</Label>
              <select
                id="res-wh"
                className="w-full mt-1 px-3 py-2 border rounded-md bg-background text-xs"
                value={defaultWarehouseId}
                onChange={(e) => {
                  setDefaultWarehouseId(e.target.value)
                  // Populate empty warehouse lines
                  setLines((prev) =>
                    prev.map((l) => (!l.warehouseId ? { ...l, warehouseId: e.target.value } : l))
                  )
                }}
              >
                <option value="">Select Warehouse...</option>
                {warehouses.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name} ({wh.warehouseCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="res-dur">Auto-Expire Duration</Label>
              <select
                id="res-dur"
                className="w-full mt-1 px-3 py-2 border rounded-md bg-background text-xs"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(parseInt(e.target.value, 10))}
              >
                <option value={15}>15 Minutes</option>
                <option value={30}>30 Minutes</option>
                <option value={60}>60 Minutes (1 Hour)</option>
                <option value={1440}>24 Hours (1 Day)</option>
                <option value={4320}>72 Hours (3 Days)</option>
              </select>
            </div>
          </div>

          {/* Lines */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold">Reservation Lines ({lines.length})</Label>
              <Button type="button" variant="outline" size="sm" onClick={addLine} className="h-7 text-xs">
                <Plus className="w-3.5 h-3.5 mr-1" /> Add Item
              </Button>
            </div>

            <div className="border rounded-md divide-y divide-border p-1 bg-muted/10">
              {lines.map((l, idx) => (
                <div key={l.id} className="p-2 flex items-center gap-2">
                  <span className="text-[11px] font-mono text-muted-foreground w-6 text-center">
                    #{idx + 1}
                  </span>

                  <div className="flex-1">
                    <VirtualItemCombobox
                      value={l.inventoryItemId}
                      error={rowErrors[l.id]?.inventoryItemId}
                      placeholder="Select Product to Reserve..."
                      onChange={(val) => updateLine(l.id, 'inventoryItemId', val)}
                    />
                  </div>

                  <select
                    className={cn(
                      'h-8 px-2 border rounded-md bg-background text-xs w-44',
                      rowErrors[l.id]?.warehouseId && 'border-destructive ring-1 ring-destructive'
                    )}
                    value={l.warehouseId || defaultWarehouseId}
                    onChange={(e) => updateLine(l.id, 'warehouseId', e.target.value)}
                    required
                  >
                    <option value="">Select Warehouse...</option>
                    {warehouses.map((wh) => (
                      <option key={wh.id} value={wh.id}>
                        {wh.name}
                      </option>
                    ))}
                  </select>

                  <Input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    placeholder="Quantity *"
                    value={l.quantityRequested}
                    onChange={(e) => updateLine(l.id, 'quantityRequested', e.target.value)}
                    className={cn(
                      'h-8 text-xs font-mono w-28',
                      rowErrors[l.id]?.quantityRequested &&
                        'border-destructive ring-1 ring-destructive'
                    )}
                    required
                  />

                  <button
                    type="button"
                    onClick={() => removeLine(l.id)}
                    disabled={lines.length <= 1}
                    className="text-muted-foreground hover:text-red-600 disabled:opacity-30 p-1"
                    title="Remove Line"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <Label htmlFor="res-notes">Notes</Label>
            <Input
              id="res-notes"
              placeholder="e.g. Layaway hold for VIP customer"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 text-xs"
            />
          </div>

          <DialogFooter className="pt-3">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              Create Reservation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
