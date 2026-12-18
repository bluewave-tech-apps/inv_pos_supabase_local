/**
 * Create Stock Reservation Modal Component
 * Feature: 007-stock-balance-engine (US4 / T033)
 * Enhanced with:
 * - Responsive mobile-to-desktop layout with sticky header/footer
 * - All dropdowns searchable via shadcn Combobox / WarehouseCombobox / VirtualItemCombobox
 * - Live Stock Balance check per (product, warehouse) with hard-block validation & Max fill
 */

import React, { useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { formatLocaleDateTime, formatLocaleNumber } from '@/lib/i18n/format'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  AlertCircle,
  BookmarkPlus,
  CheckCircle2,
  Clock,
  Loader2,
  PackageCheck,
  Plus,
  Trash2,
} from 'lucide-react'
import { createStockReservationServerFn } from '../../api/stock-reservations.server'
import { invalidateStockQueries } from '../../utils/invalidate-stock-queries'
import { VirtualItemCombobox } from '../common/VirtualItemCombobox'
import { WarehouseCombobox } from '../common/WarehouseCombobox'
import {
  buildAvailabilityKey,
  useLineStockAvailability,
} from '../../hooks/useLineStockAvailability'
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
  stockExceeded?: string
}

interface CreateReservationModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
  warehouses?: Array<{ id: string; name: string; warehouseCode: string }>
}

const REFERENCE_TYPE_OPTIONS: ComboboxOption[] = [
  {
    value: 'POS_ORDER',
    label: 'POS Order',
    subLabel: 'Point-of-sale counter or layaway hold',
    badge: 'POS',
    keywords: ['pos', 'counter', 'layaway'],
  },
  {
    value: 'SALES_ORDER',
    label: 'Sales Order',
    subLabel: 'B2B / commercial sales order allocation',
    badge: 'SO',
    keywords: ['sales', 'order', 'b2b'],
  },
  {
    value: 'TRANSFER_ORDER',
    label: 'Transfer Order',
    subLabel: 'Inter-warehouse transfer pre-allocation',
    badge: 'TO',
    keywords: ['transfer', 'warehouse'],
  },
  {
    value: 'MANUAL',
    label: 'Manual Hold',
    subLabel: 'Operator-initiated temporary stock hold',
    badge: 'MANUAL',
    keywords: ['manual', 'hold', 'custom'],
  },
]

const DURATION_OPTIONS: ComboboxOption[] = [
  { value: '15', label: '15 Minutes', subLabel: 'Short counter checkout hold', badge: '15m' },
  { value: '30', label: '30 Minutes', subLabel: 'Standard POS cart reservation', badge: '30m' },
  { value: '60', label: '60 Minutes (1 Hour)', subLabel: 'Default operational hold', badge: '1h' },
  { value: '1440', label: '24 Hours (1 Day)', subLabel: 'Same-day pickup / dispatch hold', badge: '24h' },
  { value: '4320', label: '72 Hours (3 Days)', subLabel: 'Extended order fulfillment window', badge: '72h' },
]

function createInitialLine(defaultWh = ''): ReservationLineState {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    inventoryItemId: '',
    warehouseId: defaultWh,
    quantityRequested: '',
  }
}

export function CreateReservationModal({
  isOpen,
  onClose,
  onSuccess,
  warehouses = [],
}: CreateReservationModalProps) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const [referenceType, setReferenceType] = useState<ReservationReferenceType>('POS_ORDER')
  const [referenceId, setReferenceId] = useState<string>('')
  const [defaultWarehouseId, setDefaultWarehouseId] = useState<string>('')
  const [durationMinutes, setDurationMinutes] = useState<number>(60)
  const [notes, setNotes] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [rowErrors, setRowErrors] = useState<Record<string, RowErrorState>>({})
  const [lines, setLines] = useState<ReservationLineState[]>(() => [createInitialLine()])

  const referenceTypeOptions: ComboboxOption[] = useMemo(
    () => [
      {
        value: 'POS_ORDER',
        label: t('stockBalance.reservations.createModal.referenceTypesMeta.POS_ORDER.label', 'POS Order'),
        subLabel: t('stockBalance.reservations.createModal.referenceTypesMeta.POS_ORDER.subLabel', 'Point-of-sale counter or layaway hold'),
        badge: t('stockBalance.reservations.createModal.referenceTypesMeta.POS_ORDER.badge', 'POS'),
        keywords: ['pos', 'counter', 'layaway'],
      },
      {
        value: 'SALES_ORDER',
        label: t('stockBalance.reservations.createModal.referenceTypesMeta.SALES_ORDER.label', 'Sales Order'),
        subLabel: t('stockBalance.reservations.createModal.referenceTypesMeta.SALES_ORDER.subLabel', 'B2B / commercial sales order allocation'),
        badge: t('stockBalance.reservations.createModal.referenceTypesMeta.SALES_ORDER.badge', 'SO'),
        keywords: ['sales', 'order', 'b2b'],
      },
      {
        value: 'TRANSFER_ORDER',
        label: t('stockBalance.reservations.createModal.referenceTypesMeta.TRANSFER_ORDER.label', 'Transfer Order'),
        subLabel: t('stockBalance.reservations.createModal.referenceTypesMeta.TRANSFER_ORDER.subLabel', 'Inter-warehouse transfer pre-allocation'),
        badge: t('stockBalance.reservations.createModal.referenceTypesMeta.TRANSFER_ORDER.badge', 'TO'),
        keywords: ['transfer', 'warehouse'],
      },
      {
        value: 'MANUAL',
        label: t('stockBalance.reservations.createModal.referenceTypesMeta.MANUAL.label', 'Manual Hold'),
        subLabel: t('stockBalance.reservations.createModal.referenceTypesMeta.MANUAL.subLabel', 'Operator-initiated temporary stock hold'),
        badge: t('stockBalance.reservations.createModal.referenceTypesMeta.MANUAL.badge', 'MANUAL'),
        keywords: ['manual', 'hold', 'custom'],
      },
    ],
    [t],
  )

  const durationOptions: ComboboxOption[] = useMemo(
    () =>
      (['15', '30', '60', '1440', '4320'] as const).map((val) => ({
        value: val,
        label: t(`stockBalance.reservations.createModal.durations.${val}.label`, val),
        subLabel: t(`stockBalance.reservations.createModal.durations.${val}.subLabel`, ''),
        badge: t(`stockBalance.reservations.createModal.durations.${val}.badge`, val),
      })),
    [t],
  )

  useEffect(() => {
    if (!isOpen) {
      setReferenceType('POS_ORDER')
      setReferenceId('')
      setDefaultWarehouseId('')
      setDurationMinutes(60)
      setNotes('')
      setErrorMessage(null)
      setSuccessMessage(null)
      setRowErrors({})
      setLines([createInitialLine()])
    }
  }, [isOpen])

  const expiryPreview = useMemo(() => {
    return formatLocaleDateTime(
      new Date(Date.now() + durationMinutes * 60 * 1000),
      i18n.language,
    )
  }, [durationMinutes, i18n.language, isOpen])

  // Live stock availability check for every (item, effectiveWarehouse) line
  const availabilityRequests = useMemo(
    () =>
      lines
        .map((l) => ({
          inventoryItemId: l.inventoryItemId,
          warehouseId: l.warehouseId || defaultWarehouseId,
          mode: 'RESERVATION' as const,
        }))
        .filter((r) => Boolean(r.inventoryItemId && r.warehouseId)),
    [lines, defaultWarehouseId],
  )

  const availabilityMap = useLineStockAvailability(availabilityRequests, isOpen)

  // Sum requested quantities across rows sharing the same (item, warehouse)
  const aggregatedQtyByKey = useMemo(() => {
    const sums = new Map<string, number>()
    for (const l of lines) {
      const wh = l.warehouseId || defaultWarehouseId
      if (!l.inventoryItemId || !wh) continue
      const key = buildAvailabilityKey(l.inventoryItemId, wh, undefined, 'RESERVATION')
      const q = parseFloat(l.quantityRequested)
      if (Number.isFinite(q) && q > 0) {
        sums.set(key, (sums.get(key) ?? 0) + q)
      }
    }
    return sums
  }, [lines, defaultWarehouseId])

  const totalRequested = useMemo(
    () =>
      lines.reduce((sum, l) => {
        const q = parseFloat(l.quantityRequested)
        return sum + (Number.isFinite(q) && q > 0 ? q : 0)
      }, 0),
    [lines],
  )

  const getLineStockError = (line: ReservationLineState): string | undefined => {
    const effectiveWh = line.warehouseId || defaultWarehouseId
    if (!line.inventoryItemId || !effectiveWh) return undefined
    const key = buildAvailabilityKey(line.inventoryItemId, effectiveWh, undefined, 'RESERVATION')
    const avail = availabilityMap.get(key)
    if (!avail) return undefined
    if (avail.isLoading) {
      return t('stockBalance.reservations.createModal.validationChecking', 'Checking stock balance...')
    }
    if (avail.isTransitWarehouse) {
      return t(
        'stockBalance.reservations.createModal.validationTransitWh',
        'Cannot reserve stock in Virtual Transit Warehouse.',
      )
    }
    if (avail.available <= 0) {
      return t(
        'stockBalance.reservations.createModal.validationNoStock',
        'No available stock for this item in the selected warehouse.',
      )
    }
    const qty = parseFloat(line.quantityRequested)
    const totalForKey = aggregatedQtyByKey.get(key) ?? 0
    if (Number.isFinite(qty) && qty > 0 && totalForKey > avail.available) {
      return t('stockBalance.reservations.createModal.validationExceeds', {
        requested: formatLocaleNumber(totalForKey, i18n.language, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
        available: formatLocaleNumber(avail.available, i18n.language, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
      })
    }
    return undefined
  }

  const validateLine = (
    line: ReservationLineState,
  ): { isValid: boolean; errors: RowErrorState; reason?: string } => {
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
    const stockErr = getLineStockError(line)
    if (stockErr) {
      errors.stockExceeded = stockErr
      errors.quantityRequested = true
    }

    const isValid =
      !errors.inventoryItemId &&
      !errors.warehouseId &&
      !errors.quantityRequested &&
      !errors.stockExceeded

    let reason: string | undefined
    if (errors.inventoryItemId && !line.quantityRequested) {
      reason = t(
        'stockBalance.reservations.createModal.validationItemQty',
        'Please select a product item and enter quantity (> 0).',
      )
    } else if (errors.inventoryItemId) {
      reason = t(
        'stockBalance.reservations.createModal.validationItem',
        'Please select an item to reserve.',
      )
    } else if (errors.warehouseId) {
      reason = t(
        'stockBalance.reservations.createModal.validationWarehouse',
        'Please select a warehouse.',
      )
    } else if (errors.stockExceeded) {
      reason = errors.stockExceeded
    } else if (errors.quantityRequested) {
      reason = t(
        'stockBalance.reservations.createModal.validationQtyPositive',
        'Quantity requested must be greater than zero.',
      )
    }
    return { isValid, errors, reason }
  }

  const handleDefaultWarehouseChange = (val: string) => {
    setDefaultWarehouseId(val)
    setErrorMessage(null)
    if (val) {
      // Backfill rows that don't have a warehouse selected yet
      setLines((prev) =>
        prev.map((l) => (l.warehouseId ? l : { ...l, warehouseId: val })),
      )
      setRowErrors((prev) => {
        const next: Record<string, RowErrorState> = {}
        for (const [rowId, errs] of Object.entries(prev)) {
          const { warehouseId: _wh, ...rest } = errs
          if (Object.keys(rest).length > 0) next[rowId] = rest
        }
        return next
      })
    }
  }

  const addLine = () => {
    const lastLine = lines[lines.length - 1]
    if (lastLine) {
      const { isValid, errors, reason } = validateLine(lastLine)
      if (!isValid) {
        setRowErrors((prev) => ({ ...prev, [lastLine.id]: errors }))
        setErrorMessage(
          t('stockBalance.reservations.createModal.validationCannotAdd', {
            row: formatLocaleNumber(lines.length, i18n.language),
            reason: reason ?? '',
          }),
        )
        return
      }
    }

    const seen = new Set<string>()
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]
      const wh = l.warehouseId || defaultWarehouseId
      const key = `${l.inventoryItemId}::${wh}`
      if (seen.has(key)) {
        setErrorMessage(
          t('stockBalance.reservations.createModal.validationDuplicateAdd', {
            row: formatLocaleNumber(i + 1, i18n.language),
          }),
        )
        return
      }
      seen.add(key)
    }

    setErrorMessage(null)
    setLines((prev) => [...prev, createInitialLine(defaultWarehouseId)])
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
    setErrorMessage(null)

    setRowErrors((prev) => {
      if (!prev[id]) return prev
      const updated = { ...prev[id] }
      if (field === 'inventoryItemId' && val.trim()) {
        delete updated.inventoryItemId
        delete updated.stockExceeded
      }
      if (field === 'warehouseId' && val.trim()) {
        delete updated.warehouseId
        delete updated.stockExceeded
      }
      if (field === 'quantityRequested' && parseFloat(val) > 0) {
        delete updated.quantityRequested
        delete updated.stockExceeded
      }
      if (Object.keys(updated).length === 0) {
        const copy = { ...prev }
        delete copy[id]
        return copy
      }
      return { ...prev, [id]: updated }
    })
  }

  const hasAnyStockViolation = lines.some((l) => Boolean(getLineStockError(l)))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)

    const newErrors: Record<string, RowErrorState> = {}
    let firstInvalidReason: string | null = null

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const { isValid, errors, reason } = validateLine(line)
      if (!isValid) {
        newErrors[line.id] = errors
        if (!firstInvalidReason) {
          firstInvalidReason = t('stockBalance.reservations.createModal.validationRowPrefix', {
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

    const seen = new Set<string>()
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]
      const wh = l.warehouseId || defaultWarehouseId
      const key = `${l.inventoryItemId}::${wh}`
      if (seen.has(key)) {
        setErrorMessage(
          t('stockBalance.reservations.createModal.validationDuplicateSubmit', {
            row: formatLocaleNumber(i + 1, i18n.language),
          }),
        )
        return
      }
      seen.add(key)
    }

    const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000).toISOString()

    setIsSubmitting(true)
    try {
      const res = await createStockReservationServerFn({
        data: {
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
        const msg = t('stockBalance.reservations.createModal.successToast', {
          number: res.reservationNumber,
        })
        setSuccessMessage(msg)
        toast.success(msg)
        await invalidateStockQueries(queryClient)
        onSuccess?.()
        onClose()
      }
    } catch (err: any) {
      setErrorMessage(
        err?.message ||
          t('stockBalance.reservations.createModal.errorFailed', 'Failed to create stock reservation.'),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="max-w-4xl max-h-[92dvh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-4 sm:px-6 pt-5 pb-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2.5 pe-6">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary shrink-0">
              <BookmarkPlus className="w-4 h-4" />
            </div>
            <div>
              <DialogTitle>
                {t('stockBalance.reservations.createModal.title', 'Create Stock Reservation')}
              </DialogTitle>
              <DialogDescription className="mt-0.5">
                {t(
                  'stockBalance.reservations.createModal.description',
                  'Allocate inventory to an active sales, POS, or transfer order without immediate on-hand deduction.',
                )}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5">
            {errorMessage && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            )}

            {successMessage && (
              <Alert variant="success">
                <CheckCircle2 className="h-4 w-4" />
                <AlertDescription>{successMessage}</AlertDescription>
              </Alert>
            )}

            {/* Header Metadata */}
            <div className="rounded-lg border border-border bg-muted/20 p-3.5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="res-ref-type" className="text-xs font-medium">
                    {t('stockBalance.reservations.createModal.referenceTypeLabel', 'Reference Type')}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Combobox
                    id="res-ref-type"
                    options={referenceTypeOptions}
                    value={referenceType}
                    onChange={(val) => {
                      if (val) setReferenceType(val as ReservationReferenceType)
                    }}
                    placeholder={t(
                      'stockBalance.reservations.createModal.selectReferencePlaceholder',
                      'Select reference type...',
                    )}
                    searchPlaceholder={t(
                      'stockBalance.reservations.createModal.searchReferencePlaceholder',
                      'Search reference type...',
                    )}
                    triggerClassName="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="res-ref-id" className="text-xs font-medium">
                    {t('stockBalance.reservations.createModal.referenceNumberLabel', 'Reference Number')}
                  </Label>
                  <Input
                    id="res-ref-id"
                    placeholder={t(
                      'stockBalance.reservations.createModal.referenceNumberPlaceholder',
                      'e.g. POS-9821 or SO-2026-001',
                    )}
                    value={referenceId}
                    onChange={(e) => setReferenceId(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="res-wh" className="text-xs font-medium">
                    {t('stockBalance.reservations.createModal.defaultWarehouseLabel', 'Default Warehouse')}
                  </Label>
                  <WarehouseCombobox
                    id="res-wh"
                    value={defaultWarehouseId}
                    onChange={handleDefaultWarehouseChange}
                    warehouses={warehouses}
                    placeholder={t(
                      'stockBalance.reservations.createModal.defaultWarehousePlaceholder',
                      'Select default warehouse...',
                    )}
                    allowClear
                    triggerClassName="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="res-dur" className="text-xs font-medium">
                    {t('stockBalance.reservations.createModal.durationLabel', 'Auto-Expire Duration')}
                  </Label>
                  <Combobox
                    id="res-dur"
                    options={durationOptions}
                    value={String(durationMinutes)}
                    onChange={(val) => {
                      if (val) setDurationMinutes(parseInt(val, 10))
                    }}
                    placeholder={t(
                      'stockBalance.reservations.createModal.durationPlaceholder',
                      'Select duration...',
                    )}
                    searchPlaceholder={t(
                      'stockBalance.reservations.createModal.durationSearchPlaceholder',
                      'Search hold duration...',
                    )}
                    triggerClassName="h-9 text-xs"
                  />
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Clock className="w-3 h-3 shrink-0" />
                    {t('stockBalance.reservations.createModal.expiresPreview', {
                      time: expiryPreview,
                    })}
                  </p>
                </div>
              </div>
            </div>

            {/* Reservation Lines */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Label className="text-sm font-semibold">
                    {t('stockBalance.reservations.createModal.linesTitle', {
                      count: formatLocaleNumber(lines.length, i18n.language),
                    })}
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    {t(
                      'stockBalance.reservations.createModal.linesHint',
                      'Requested quantities are validated live against current available stock in the chosen warehouse.',
                    )}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addLine}
                >
                  <Plus className="w-3.5 h-3.5 me-1" />{' '}
                  {t('stockBalance.reservations.createModal.addItem', 'Add Item')}
                </Button>
              </div>

              {/* Desktop Column Headers */}
              <div className="hidden md:grid md:grid-cols-12 gap-2.5 px-3 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                <div className="col-span-1">
                  {t('stockBalance.reservations.createModal.rowIndex', '#')}
                </div>
                <div className="col-span-5">
                  {t('stockBalance.reservations.createModal.productItem', 'Product Item')}
                </div>
                <div className="col-span-3">
                  {t('stockBalance.reservations.createModal.warehouseLabel', 'Warehouse')}
                </div>
                <div className="col-span-2">
                  {t('stockBalance.reservations.createModal.quantityLabel', 'Quantity')}
                </div>
                <div className="col-span-1 text-end">
                  {t('stockBalance.reservations.createModal.removeCol', 'Remove')}
                </div>
              </div>

              <div className="space-y-2.5">
                {lines.map((l, idx) => {
                  const effectiveWh = l.warehouseId || defaultWarehouseId
                  const availKey =
                    l.inventoryItemId && effectiveWh
                      ? buildAvailabilityKey(
                          l.inventoryItemId,
                          effectiveWh,
                          undefined,
                          'RESERVATION',
                        )
                      : null
                  const avail = availKey ? availabilityMap.get(availKey) : undefined
                  const liveStockErr = getLineStockError(l)
                  const qtyNum = parseFloat(l.quantityRequested)
                  const hasStockError =
                    Boolean(liveStockErr && !avail?.isLoading) ||
                    Boolean(rowErrors[l.id]?.stockExceeded)

                  return (
                    <div
                      key={l.id}
                      className={cn(
                        'rounded-lg border p-3 bg-card transition-colors space-y-2',
                        hasStockError
                          ? 'border-destructive/60 bg-destructive/5'
                          : 'border-border',
                      )}
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start md:items-center">
                        <div className="flex items-center justify-between md:justify-center md:col-span-1">
                          <Badge variant="outline" className="font-mono text-[11px]">
                            #{idx + 1}
                          </Badge>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeLine(l.id)}
                            disabled={lines.length <= 1}
                            className="h-7 w-7 text-destructive md:hidden"
                            title={t('stockBalance.reservations.createModal.removeLine', 'Remove Line')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>

                        <div className="md:col-span-5 space-y-1">
                          <Label className="text-[11px] text-muted-foreground md:hidden">
                            {t('stockBalance.reservations.createModal.productItem', 'Product Item')} *
                          </Label>
                          <VirtualItemCombobox
                            value={l.inventoryItemId}
                            error={rowErrors[l.id]?.inventoryItemId}
                            placeholder={t(
                              'stockBalance.reservations.createModal.selectProduct',
                              'Select Product to Reserve...',
                            )}
                            onChange={(val) => updateLine(l.id, 'inventoryItemId', val)}
                          />
                        </div>

                        <div className="md:col-span-3 space-y-1">
                          <Label className="text-[11px] text-muted-foreground md:hidden">
                            {t('stockBalance.reservations.createModal.warehouseLabel', 'Warehouse')} *
                          </Label>
                          <WarehouseCombobox
                            value={effectiveWh}
                            onChange={(val) => updateLine(l.id, 'warehouseId', val)}
                            warehouses={warehouses}
                            error={rowErrors[l.id]?.warehouseId}
                            placeholder={t(
                              'stockBalance.reservations.createModal.selectWarehouse',
                              'Select Warehouse...',
                            )}
                          />
                        </div>

                        <div className="md:col-span-2 space-y-1">
                          <Label className="text-[11px] text-muted-foreground md:hidden">
                            {t('stockBalance.reservations.createModal.quantityLabel', 'Quantity')} *
                          </Label>
                          <div className="flex items-center gap-1">
                            <Input
                              type="number"
                              inputMode="decimal"
                              step="0.0001"
                              min="0.0001"
                              placeholder={t('stockBalance.reservations.createModal.qtyPlaceholder', 'Qty *')}
                              value={l.quantityRequested}
                              onChange={(e) =>
                                updateLine(l.id, 'quantityRequested', e.target.value)
                              }
                              dir="ltr"
                              className={cn(
                                'h-8 text-xs font-mono',
                                (rowErrors[l.id]?.quantityRequested || hasStockError) &&
                                  'border-destructive ring-1 ring-destructive',
                              )}
                              required
                            />
                            {avail && !avail.isLoading && !avail.isTransitWarehouse && avail.available > 0 && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="h-8 px-2 text-[10px] font-mono shrink-0"
                                onClick={() =>
                                  updateLine(l.id, 'quantityRequested', String(avail.available))
                                }
                                title={t(
                                  'stockBalance.reservations.createModal.fillMaxTitle',
                                  'Fill maximum available quantity',
                                )}
                              >
                                {t('stockBalance.reservations.createModal.maxBtn', 'Max')}
                              </Button>
                            )}
                          </div>
                        </div>

                        <div className="hidden md:flex md:col-span-1 justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeLine(l.id)}
                            disabled={lines.length <= 1}
                            className="h-8 w-8 text-destructive hover:bg-destructive/10"
                            title={t('stockBalance.reservations.createModal.removeLine', 'Remove Line')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>

                      {/* Live Stock Availability Bar */}
                      {l.inventoryItemId && effectiveWh && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-border/50 text-[11px]">
                          {avail?.isLoading ? (
                            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              {t(
                                'stockBalance.reservations.createModal.checkingBalance',
                                'Checking warehouse stock balance...',
                              )}
                            </span>
                          ) : avail ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge
                                variant={
                                  avail.isTransitWarehouse || avail.available <= 0
                                    ? 'destructive'
                                    : hasStockError
                                      ? 'warning'
                                      : 'success'
                                }
                                className="font-mono text-[10px] gap-1"
                              >
                                <PackageCheck className="w-3 h-3" />
                                {t('stockBalance.reservations.createModal.availBadge', {
                                  qty: formatLocaleNumber(avail.available, i18n.language, {
                                    maximumFractionDigits: 4,
                                  }),
                                  uom: avail.uomCode,
                                })}
                              </Badge>
                              <span className="text-muted-foreground font-mono">
                                {t('stockBalance.reservations.createModal.onHandReserved', {
                                  onHand: formatLocaleNumber(avail.onHand, i18n.language, {
                                    maximumFractionDigits: 4,
                                  }),
                                  reserved: formatLocaleNumber(avail.reserved, i18n.language, {
                                    maximumFractionDigits: 4,
                                  }),
                                })}
                              </span>
                              {avail.nonAvailableBreakdown.length > 0 && (
                                <span className="text-muted-foreground">
                                  ({avail.nonAvailableBreakdown.join(', ')})
                                </span>
                              )}
                            </div>
                          ) : null}

                          {liveStockErr && !avail?.isLoading && (
                            <span className="text-destructive font-medium flex items-center gap-1">
                              <AlertCircle className="w-3 h-3 shrink-0" />
                              {liveStockErr}
                            </span>
                          )}
                          {!liveStockErr && Number.isFinite(qtyNum) && qtyNum > 0 && avail && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-mono">
                              {t('stockBalance.reservations.createModal.remainingUnreserved', {
                                qty: formatLocaleNumber(
                                  Math.max(0, avail.available - qtyNum),
                                  i18n.language,
                                  { maximumFractionDigits: 4 },
                                ),
                                uom: avail.uomCode,
                              })}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="res-notes" className="text-xs font-medium">
                {t('stockBalance.reservations.createModal.notesLabel', 'Reservation Notes')}
              </Label>
              <Textarea
                id="res-notes"
                rows={2}
                placeholder={t(
                  'stockBalance.reservations.createModal.notesPlaceholder',
                  'e.g. Layaway hold for VIP customer or priority order allocation',
                )}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter className="px-4 sm:px-6 py-3.5 border-t border-border bg-muted/20 flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 shrink-0">
            <div className="text-xs text-muted-foreground font-mono text-center sm:text-start">
              {t('stockBalance.reservations.createModal.footerSummary', {
                lines: formatLocaleNumber(lines.length, i18n.language),
                units: formatLocaleNumber(totalRequested, i18n.language, {
                  maximumFractionDigits: 4,
                }),
              })}
            </div>
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                {t('stockBalance.reservations.createModal.cancel', 'Cancel')}
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || hasAnyStockViolation}
              >
                {isSubmitting && <Loader2 className="w-4 h-4 me-1.5 animate-spin" />}
                {t('stockBalance.reservations.createModal.submit', 'Create Reservation')}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
