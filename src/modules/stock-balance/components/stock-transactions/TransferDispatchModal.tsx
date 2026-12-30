/**
 * Inter-Warehouse Transfer Dispatch Wizard Modal
 * Feature: 007-stock-balance-engine (US6 / T045)
 * Enhanced with:
 * - Searchable shadcn WarehouseCombobox for Origin & Destination
 * - Virtualized Product Item Search & Origin-Warehouse-Scoped Bin Combobox
 * - Live Stock Availability Check with Hard-Block Guard & One-Click Max Fill
 * - Responsive Mobile-to-Desktop Line Cards & Sticky Header/Footer
 */

import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import {
  AlertCircle,
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  Loader2,
  PackageCheck,
  Plus,
  Trash2,
} from 'lucide-react'
import type React from 'react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatLocaleNumber } from '@/lib/i18n/format'
import { cn } from '@/lib/utils'
import { postTransferDispatchServerFn } from '../../api/stock-transactions.server'
import {
  buildAvailabilityKey,
  useLineStockAvailability,
} from '../../hooks/useLineStockAvailability'
import { invalidateStockQueries } from '../../utils/invalidate-stock-queries'
import { VirtualItemCombobox } from '../common/VirtualItemCombobox'
import { WarehouseCombobox } from '../common/WarehouseCombobox'
import { WarehouseLocationCombobox } from '../common/WarehouseLocationCombobox'

interface DispatchLineState {
  id: string
  inventoryItemId: string
  inventoryCode: string
  quantity: string
  originLocationId: string
  notes: string
}

interface RowErrorState {
  inventoryItemId?: boolean
  quantity?: boolean
  stockExceeded?: string
}

interface TransferDispatchModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
  onDispatched?: (info: {
    transactionId: string
    transactionNumber: string
    destinationWarehouseId: string
    destinationWarehouseName?: string
  }) => void
  warehouses?: Array<{ id: string; name: string; warehouseCode: string }>
}

function createInitialLine(): DispatchLineState {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    inventoryItemId: '',
    inventoryCode: '',
    quantity: '',
    originLocationId: '',
    notes: '',
  }
}

export function TransferDispatchModal({
  isOpen,
  onClose,
  onSuccess,
  onDispatched,
  warehouses = [],
}: TransferDispatchModalProps) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [originWarehouseId, setOriginWarehouseId] = useState<string>('')
  const [destinationWarehouseId, setDestinationWarehouseId] = useState<string>('')
  const [referenceId, setReferenceId] = useState<string>('')
  const [notes, setNotes] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [rowErrors, setRowErrors] = useState<Record<string, RowErrorState>>({})
  const [lines, setLines] = useState<DispatchLineState[]>(() => [createInitialLine()])

  // Reset form state cleanly when closed
  useEffect(() => {
    if (!isOpen) {
      setOriginWarehouseId('')
      setDestinationWarehouseId('')
      setReferenceId('')
      setNotes('')
      setErrorMessage(null)
      setSuccessMessage(null)
      setRowErrors({})
      setLines([createInitialLine()])
    }
  }, [isOpen])

  const destinationWarehouses = useMemo(
    () => warehouses.filter((wh) => wh.id !== originWarehouseId),
    [warehouses, originWarehouseId],
  )

  const originWh = useMemo(
    () => warehouses.find((w) => w.id === originWarehouseId),
    [warehouses, originWarehouseId],
  )
  const destWh = useMemo(
    () => warehouses.find((w) => w.id === destinationWarehouseId),
    [warehouses, destinationWarehouseId],
  )

  // Live stock availability per line
  const availabilityRequests = useMemo(
    () =>
      lines
        .filter((l) => Boolean(l.inventoryItemId && originWarehouseId))
        .map((l) => ({
          inventoryItemId: l.inventoryItemId,
          warehouseId: originWarehouseId,
          locationId: l.originLocationId || undefined,
          mode: 'DISPATCH' as const,
        })),
    [lines, originWarehouseId],
  )

  const availabilityMap = useLineStockAvailability(availabilityRequests, isOpen)

  // Aggregate requested qty per (item + bin) key to catch split-line over-dispatch
  const aggregatedQtyByKey = useMemo(() => {
    const sums = new Map<string, number>()
    for (const l of lines) {
      if (!l.inventoryItemId || !originWarehouseId) continue
      const key = buildAvailabilityKey(
        l.inventoryItemId,
        originWarehouseId,
        l.originLocationId || undefined,
        'DISPATCH',
      )
      const q = parseFloat(l.quantity)
      if (Number.isFinite(q) && q > 0) {
        sums.set(key, (sums.get(key) ?? 0) + q)
      }
    }
    return sums
  }, [lines, originWarehouseId])

  const totalUnits = useMemo(
    () =>
      lines.reduce((sum, l) => {
        const q = parseFloat(l.quantity)
        return sum + (Number.isFinite(q) && q > 0 ? q : 0)
      }, 0),
    [lines],
  )

  const handleOriginWarehouseChange = (val: string) => {
    setOriginWarehouseId(val)
    setErrorMessage(null)
    if (val && val === destinationWarehouseId) {
      setDestinationWarehouseId('')
    }
    // Clear origin bin locations since bins belong to the previous warehouse
    setLines((prev) => prev.map((l) => ({ ...l, originLocationId: '' })))
  }

  const getLineStockError = (line: DispatchLineState): string | undefined => {
    if (!line.inventoryItemId || !originWarehouseId) return undefined
    const key = buildAvailabilityKey(
      line.inventoryItemId,
      originWarehouseId,
      line.originLocationId || undefined,
      'DISPATCH',
    )
    const avail = availabilityMap.get(key)
    if (!avail) return undefined
    if (avail.isLoading) return t('stockBalance.transactions.dispatchModal.validationChecking')
    if (avail.isTransitWarehouse)
      return t('stockBalance.transactions.dispatchModal.validationTransitWh')
    const qty = parseFloat(line.quantity)
    const totalForKey = aggregatedQtyByKey.get(key) ?? 0
    if (avail.available <= 0) {
      if (!line.originLocationId && avail.binnedAvailable > 0) {
        return t('stockBalance.transactions.dispatchModal.validationUnbinnedZero', {
          binned: formatLocaleNumber(avail.binnedAvailable, i18n.language, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }),
        })
      }
      return t('stockBalance.transactions.dispatchModal.validationNoStock')
    }
    if (Number.isFinite(qty) && qty > 0 && totalForKey > avail.available) {
      return t('stockBalance.transactions.dispatchModal.validationExceeds', {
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
    line: DispatchLineState,
  ): { isValid: boolean; errors: RowErrorState; reason?: string } => {
    const errors: RowErrorState = {}
    if (!line.inventoryItemId.trim()) {
      errors.inventoryItemId = true
    }
    const qty = parseFloat(line.quantity)
    if (!line.quantity || Number.isNaN(qty) || qty <= 0) {
      errors.quantity = true
    }
    const stockErr = getLineStockError(line)
    if (stockErr) {
      errors.stockExceeded = stockErr
      errors.quantity = true
    }

    const isValid = !errors.inventoryItemId && !errors.quantity && !errors.stockExceeded
    let reason: string | undefined
    if (errors.inventoryItemId && !line.quantity) {
      reason = t('stockBalance.transactions.dispatchModal.validationItemQty')
    } else if (errors.inventoryItemId) {
      reason = t('stockBalance.transactions.dispatchModal.validationItem')
    } else if (errors.stockExceeded) {
      reason = errors.stockExceeded
    } else if (errors.quantity) {
      reason = t('stockBalance.transactions.dispatchModal.validationQtyPositive')
    }
    return { isValid, errors, reason }
  }

  const handleAddLine = () => {
    const lastLine = lines[lines.length - 1]
    if (lastLine) {
      const { isValid, errors, reason } = validateLine(lastLine)
      if (!isValid) {
        setRowErrors((prev) => ({ ...prev, [lastLine.id]: errors }))
        setErrorMessage(
          t('stockBalance.transactions.dispatchModal.validationCannotAdd', {
            row: lines.length,
            reason: reason ?? '',
          }),
        )
        return
      }
    }

    const seen = new Set<string>()
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]
      const key = `${l.inventoryItemId}::${l.originLocationId || 'DEFAULT'}`
      if (seen.has(key)) {
        setErrorMessage(
          t('stockBalance.transactions.dispatchModal.validationDuplicateAdd', {
            row: i + 1,
          }),
        )
        return
      }
      seen.add(key)
    }

    setErrorMessage(null)
    setLines((prev) => [...prev, createInitialLine()])
  }

  const handleRemoveLine = (id: string) => {
    if (lines.length === 1) return
    setLines((prev) => prev.filter((l) => l.id !== id))
    setRowErrors((prev) => {
      const copy = { ...prev }
      delete copy[id]
      return copy
    })
    setErrorMessage(null)
  }

  const handleLineChange = (id: string, field: keyof DispatchLineState, value: string) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, [field]: value } : l)))
    setErrorMessage(null)

    setRowErrors((prev) => {
      if (!prev[id]) return prev
      const updated = { ...prev[id] }
      if (field === 'inventoryItemId' && value.trim()) {
        delete updated.inventoryItemId
        delete updated.stockExceeded
      }
      if (field === 'originLocationId') {
        delete updated.stockExceeded
      }
      if (field === 'quantity' && parseFloat(value) > 0) {
        delete updated.quantity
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

  const hasAnyLiveStockViolation = lines.some((l) => Boolean(getLineStockError(l)))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)

    if (!originWarehouseId) {
      setErrorMessage(t('stockBalance.transactions.dispatchModal.validationOriginRequired'))
      return
    }
    if (!destinationWarehouseId) {
      setErrorMessage(t('stockBalance.transactions.dispatchModal.validationDestRequired'))
      return
    }
    if (originWarehouseId === destinationWarehouseId) {
      setErrorMessage(t('stockBalance.transactions.dispatchModal.validationSameWarehouse'))
      return
    }

    const newErrors: Record<string, RowErrorState> = {}
    let firstInvalidReason: string | null = null

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const { isValid, errors, reason } = validateLine(line)
      if (!isValid) {
        newErrors[line.id] = errors
        if (!firstInvalidReason) {
          firstInvalidReason = t('stockBalance.transactions.dispatchModal.validationRowPrefix', {
            row: i + 1,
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
      const key = `${l.inventoryItemId}::${l.originLocationId || 'DEFAULT'}`
      if (seen.has(key)) {
        setErrorMessage(
          t('stockBalance.transactions.dispatchModal.validationDuplicateSubmit', {
            row: i + 1,
          }),
        )
        return
      }
      seen.add(key)
    }

    setIsSubmitting(true)
    try {
      const result = await postTransferDispatchServerFn({
        data: {
          originWarehouseId,
          destinationWarehouseId,
          referenceType: 'TRANSFER_ORDER',
          referenceId: referenceId || undefined,
          notes: notes || undefined,
          lines: lines.map((l) => ({
            inventoryItemId: l.inventoryItemId,
            quantity: l.quantity,
            originLocationId: l.originLocationId || undefined,
            notes: l.notes || undefined,
          })),
        },
      })

      const destWh = warehouses.find((w) => w.id === destinationWarehouseId)
      const msg = t('stockBalance.transactions.dispatchModal.successToast', {
        number: result.transactionNumber,
        destination:
          destWh?.name ?? t('stockBalance.transactions.dispatchModal.defaultDestination'),
      })
      setSuccessMessage(msg)
      toast.success(msg, {
        action: {
          label: t('stockBalance.transactions.dispatchModal.viewInTransitAction'),
          onClick: () => {
            void navigate({
              to: '/stock-balance/in-transit',
              search: { search: result.transactionNumber },
            })
          },
        },
      })
      await invalidateStockQueries(queryClient)
      onDispatched?.({
        transactionId: result.transactionId,
        transactionNumber: result.transactionNumber,
        destinationWarehouseId,
        destinationWarehouseName: destWh?.name,
      })
      onSuccess?.()
      onClose()
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error && err.message
          ? err.message
          : t('stockBalance.transactions.dispatchModal.errorFailed'),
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
              <ArrowRightLeft className="w-4 h-4" />
            </div>
            <div>
              <DialogTitle>{t('stockBalance.transactions.dispatchModal.title')}</DialogTitle>
              <DialogDescription className="mt-0.5">
                {t('stockBalance.transactions.dispatchModal.description')}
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

            {/* Warehouse Route Selection */}
            <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="origin-wh" className="text-xs font-medium">
                    {t('stockBalance.transactions.dispatchModal.originLabel')}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <WarehouseCombobox
                    id="origin-wh"
                    value={originWarehouseId}
                    onChange={handleOriginWarehouseChange}
                    warehouses={warehouses}
                    placeholder={t('stockBalance.transactions.dispatchModal.originPlaceholder')}
                    triggerClassName="h-9 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="dest-wh" className="text-xs font-medium">
                    {t('stockBalance.transactions.dispatchModal.destinationLabel')}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <WarehouseCombobox
                    id="dest-wh"
                    value={destinationWarehouseId}
                    onChange={(val) => {
                      setDestinationWarehouseId(val)
                      setErrorMessage(null)
                    }}
                    warehouses={destinationWarehouses}
                    placeholder={t(
                      'stockBalance.transactions.dispatchModal.destinationPlaceholder',
                    )}
                    triggerClassName="h-9 text-xs"
                  />
                </div>
              </div>

              {originWh && destWh && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border/60 text-xs">
                  <span className="text-muted-foreground font-medium">
                    {t('stockBalance.transactions.dispatchModal.routeLabel')}
                  </span>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {originWh.warehouseCode} • {originWh.name}
                  </Badge>
                  <ArrowRight className="w-3.5 h-3.5 text-primary shrink-0 rtl:rotate-180" />
                  <Badge variant="info" className="font-mono text-[11px]">
                    {destWh.warehouseCode} • {destWh.name}
                  </Badge>
                </div>
              )}
            </div>

            {/* Reference & Dispatch Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="ref-id" className="text-xs font-medium">
                  {t('stockBalance.transactions.dispatchModal.referenceLabel')}
                </Label>
                <Input
                  id="ref-id"
                  placeholder={t('stockBalance.transactions.dispatchModal.referencePlaceholder')}
                  value={referenceId}
                  onChange={(e) => setReferenceId(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="notes" className="text-xs font-medium">
                  {t('stockBalance.transactions.dispatchModal.notesLabel')}
                </Label>
                <Input
                  id="notes"
                  placeholder={t('stockBalance.transactions.dispatchModal.notesPlaceholder')}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {/* Line Items */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Label className="text-sm font-semibold">
                    {t('stockBalance.transactions.dispatchModal.linesTitle', {
                      count: lines.length,
                    })}
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    {t('stockBalance.transactions.dispatchModal.linesHint')}
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={handleAddLine}>
                  <Plus className="w-3.5 h-3.5 me-1" />
                  {t('stockBalance.transactions.dispatchModal.addLine')}
                </Button>
              </div>

              {/* Desktop Column Header */}
              <div className="hidden md:grid md:grid-cols-12 gap-2.5 px-3 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                <div className="col-span-1">
                  {t('stockBalance.transactions.dispatchModal.rowIndex')}
                </div>
                <div className="col-span-5">
                  {t('stockBalance.transactions.dispatchModal.productHeader')}
                </div>
                <div className="col-span-3">
                  {t('stockBalance.transactions.dispatchModal.originBinHeader')}
                </div>
                <div className="col-span-2">
                  {t('stockBalance.transactions.dispatchModal.quantityHeader')}
                </div>
                <div className="col-span-1 text-end">
                  {t('stockBalance.transactions.dispatchModal.removeHeader')}
                </div>
              </div>

              <div className="space-y-2.5">
                {lines.map((line, idx) => {
                  const availKey =
                    line.inventoryItemId && originWarehouseId
                      ? buildAvailabilityKey(
                          line.inventoryItemId,
                          originWarehouseId,
                          line.originLocationId || undefined,
                          'DISPATCH',
                        )
                      : null
                  const avail = availKey ? availabilityMap.get(availKey) : undefined
                  const liveStockErr = getLineStockError(line)
                  const qtyNum = parseFloat(line.quantity)
                  const exceedsStock =
                    Boolean(liveStockErr && !avail?.isLoading) ||
                    Boolean(rowErrors[line.id]?.stockExceeded)

                  return (
                    <div
                      key={line.id}
                      className={cn(
                        'rounded-lg border p-3 bg-card transition-colors space-y-2',
                        exceedsStock ? 'border-destructive/60 bg-destructive/5' : 'border-border',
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
                            className="h-7 w-7 text-destructive md:hidden"
                            disabled={lines.length === 1}
                            onClick={() => handleRemoveLine(line.id)}
                            title={t('stockBalance.transactions.dispatchModal.removeLine')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>

                        <div className="md:col-span-5 space-y-1">
                          <Label className="text-[11px] text-muted-foreground md:hidden">
                            {t('stockBalance.transactions.dispatchModal.productHeader')} *
                          </Label>
                          <VirtualItemCombobox
                            value={line.inventoryItemId}
                            error={rowErrors[line.id]?.inventoryItemId}
                            placeholder={t('stockBalance.transactions.dispatchModal.selectProduct')}
                            onChange={(val, item) => {
                              handleLineChange(line.id, 'inventoryItemId', val)
                              if (item) {
                                handleLineChange(line.id, 'inventoryCode', item.inventoryCode)
                              }
                            }}
                          />
                        </div>

                        <div className="md:col-span-3 space-y-1">
                          <Label className="text-[11px] text-muted-foreground md:hidden">
                            {t('stockBalance.transactions.dispatchModal.originBinHeader')}
                          </Label>
                          <WarehouseLocationCombobox
                            value={line.originLocationId}
                            warehouseId={originWarehouseId}
                            disabled={!originWarehouseId}
                            placeholder={
                              originWarehouseId
                                ? t('stockBalance.transactions.dispatchModal.unbinnedSelectBin')
                                : t('stockBalance.transactions.dispatchModal.selectOriginFirst')
                            }
                            onChange={(val) => handleLineChange(line.id, 'originLocationId', val)}
                          />
                        </div>

                        <div className="md:col-span-2 space-y-1">
                          <Label className="text-[11px] text-muted-foreground md:hidden">
                            {t('stockBalance.transactions.dispatchModal.quantityHeader')} *
                          </Label>
                          <div className="flex items-center gap-1">
                            <Input
                              type="number"
                              inputMode="decimal"
                              dir="ltr"
                              step="0.0001"
                              min="0.0001"
                              placeholder={t(
                                'stockBalance.transactions.dispatchModal.qtyPlaceholder',
                              )}
                              value={line.quantity}
                              onChange={(e) =>
                                handleLineChange(line.id, 'quantity', e.target.value)
                              }
                              className={cn(
                                'h-8 text-xs font-mono',
                                (rowErrors[line.id]?.quantity || exceedsStock) &&
                                  'border-destructive ring-1 ring-destructive',
                              )}
                              required
                            />
                            {avail && !avail.isLoading && avail.available > 0 && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                className="h-8 px-2 text-[10px] font-mono shrink-0"
                                onClick={() =>
                                  handleLineChange(line.id, 'quantity', String(avail.available))
                                }
                                title={t('stockBalance.transactions.dispatchModal.fillMaxTitle')}
                              >
                                {t('stockBalance.transactions.dispatchModal.maxBtn')}
                              </Button>
                            )}
                          </div>
                        </div>

                        <div className="hidden md:flex md:col-span-1 justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:bg-destructive/10"
                            disabled={lines.length === 1}
                            onClick={() => handleRemoveLine(line.id)}
                            title={t('stockBalance.transactions.dispatchModal.removeLine')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>

                      {/* Live Stock Availability Bar */}
                      {line.inventoryItemId && originWarehouseId && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-border/50 text-[11px]">
                          {avail?.isLoading ? (
                            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              {t('stockBalance.transactions.dispatchModal.checkingStock')}
                            </span>
                          ) : avail ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge
                                variant={
                                  avail.isTransitWarehouse || avail.available <= 0
                                    ? 'destructive'
                                    : exceedsStock
                                      ? 'warning'
                                      : 'success'
                                }
                                className="font-mono text-[10px] gap-1"
                              >
                                <PackageCheck className="w-3 h-3" />
                                {t('stockBalance.transactions.dispatchModal.availBadge', {
                                  qty: formatLocaleNumber(avail.available, i18n.language, {
                                    maximumFractionDigits: 4,
                                  }),
                                  uom: avail.uomCode,
                                })}
                              </Badge>
                              <span className="text-muted-foreground font-mono">
                                {t('stockBalance.transactions.dispatchModal.onHandReserved', {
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
                              {t('stockBalance.transactions.dispatchModal.remainingAfterDispatch', {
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
          </div>

          <DialogFooter className="px-4 sm:px-6 py-3.5 border-t border-border bg-muted/20 flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 shrink-0">
            <div className="text-xs text-muted-foreground font-mono text-center sm:text-start">
              {t('stockBalance.transactions.dispatchModal.footerSummary', {
                lines: lines.length,
                units: formatLocaleNumber(totalUnits, i18n.language, {
                  maximumFractionDigits: 4,
                }),
              })}
            </div>
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                {t('stockBalance.transactions.dispatchModal.cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting || hasAnyLiveStockViolation}>
                {isSubmitting && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
                {t('stockBalance.transactions.dispatchModal.submit')}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
