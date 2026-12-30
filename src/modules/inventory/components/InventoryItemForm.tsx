/**
 * Create / Edit Inventory Item Dialog Form with React Hook Form & Zod
 * Feature: 006-inventory-items-tracking
 */

import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  CreateInventoryItemSchema,
  type CreateInventoryItemInput,
} from '../schemas/inventory-item.schema'
import {
  useCreateInventoryItemMutation,
  useInventoryOnboardingLookupsQuery,
} from '../queries/useInventoryItems'
import { AlertCircle, CheckCircle2, PackagePlus } from 'lucide-react'

interface InventoryItemFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: (itemId: string) => void
}

export function InventoryItemForm({ open, onOpenChange, onCreated }: InventoryItemFormProps) {
  const { data: lookups, isLoading: lookupsLoading } = useInventoryOnboardingLookupsQuery()
  const createMutation = useCreateInventoryItemMutation()
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateInventoryItemInput>({
    resolver: zodResolver(CreateInventoryItemSchema),
    defaultValues: {
      productVariantId: '',
      inventoryCode: '',
      stockUomId: '',
      description: '',
      trackingPolicy: {
        isBatchTracked: false,
        isSerialTracked: false,
        isExpiryTracked: false,
        isMfgDateTracked: false,
        issueStrategy: 'FIFO',
        minShelfLifeDays: 0,
        requireSupplierBatch: false,
      },
    },
  })

  const issueStrategy = watch('trackingPolicy.issueStrategy')

  const handleVariantSelect = (variantId: string) => {
    setValue('productVariantId', variantId)
    const found = lookups?.variants.find((v) => v.id === variantId)
    if (found) {
      setValue('stockUomId', found.baseUomId)
      setValue('inventoryCode', `INV-${found.variantCode}`.slice(0, 40))
    }
  }

  const onSubmit = async (values: CreateInventoryItemInput) => {
    setServerError(null)
    try {
      const result = await createMutation.mutateAsync(values)
      reset()
      onOpenChange(false)
      onCreated?.(result.id)
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Failed to create inventory item')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl bg-card border-border text-foreground">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold text-foreground">
            <PackagePlus className="h-4 w-4 text-[var(--status-amber-text)]" aria-hidden="true" />
            Onboard Master Inventory Item
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Bind a stockable product variant 1:1 to an authoritative inventory item master record and configure tracking governance.
          </DialogDescription>
        </DialogHeader>

        {serverError && (
          <div role="alert" className="flex items-center gap-2 rounded-md border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-2.5 text-xs text-[var(--status-rose-text)]">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4 text-xs">
          {/* Product Variant Selector */}
          <div className="space-y-1.5">
            <label htmlFor="inv-item-variant" className="font-semibold text-foreground/85">
              Stockable Product Variant <span className="text-[var(--status-rose-text)]" aria-hidden="true">*</span>
            </label>
            <select
              id="inv-item-variant"
              aria-invalid={Boolean(errors.productVariantId) || undefined}
              aria-describedby={errors.productVariantId ? 'inv-item-variant-err' : undefined}
              {...register('productVariantId')}
              onChange={(e) => handleVariantSelect(e.target.value)}
              disabled={lookupsLoading}
              className="w-full h-(--control-h) rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">Select stockable product variant...</option>
              {(lookups?.variants ?? []).map((v) => (
                <option key={v.id} value={v.id} disabled={v.alreadyTracked}>
                  [{v.sku}] {v.variantName} ({v.productType})
                  {v.alreadyTracked ? ' — Already Tracked' : ''}
                </option>
              ))}
            </select>
            {errors.productVariantId && (
              <p id="inv-item-variant-err" role="alert" className="text-[var(--status-rose-text)] text-[11px]">
                {errors.productVariantId.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Inventory Code */}
            <div className="space-y-1.5">
              <label htmlFor="inv-item-code" className="font-semibold text-foreground/85">
                Inventory Code <span className="text-[var(--status-rose-text)]" aria-hidden="true">*</span>
              </label>
              <Input
                id="inv-item-code"
                aria-invalid={Boolean(errors.inventoryCode) || undefined}
                aria-describedby={errors.inventoryCode ? 'inv-item-code-err' : undefined}
                {...register('inventoryCode')}
                placeholder="INV-ESP-001"
                className="h-8 text-xs font-mono bg-background border-input"
              />
              {errors.inventoryCode && (
                <p id="inv-item-code-err" role="alert" className="text-[var(--status-rose-text)] text-[11px]">
                  {errors.inventoryCode.message}
                </p>
              )}
            </div>

            {/* Stock UOM */}
            <div className="space-y-1.5">
              <label htmlFor="inv-item-uom" className="font-semibold text-foreground/85">
                Stock Unit of Measure <span className="text-[var(--status-rose-text)]" aria-hidden="true">*</span>
              </label>
              <select
                id="inv-item-uom"
                aria-invalid={Boolean(errors.stockUomId) || undefined}
                aria-describedby={errors.stockUomId ? 'inv-item-uom-err' : undefined}
                {...register('stockUomId')}
                className="w-full h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Select Stock UOM...</option>
                {(lookups?.uoms ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} — {u.name}
                  </option>
                ))}
              </select>
              {errors.stockUomId && (
                <p id="inv-item-uom-err" role="alert" className="text-[var(--status-rose-text)] text-[11px]">
                  {errors.stockUomId.message}
                </p>
              )}
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label htmlFor="inv-item-desc" className="font-semibold text-foreground/85">Operational Description / Notes</label>
            <Input
              id="inv-item-desc"
              {...register('description')}
              placeholder="Handling instructions, packaging notes, or internal reference..."
              className="h-8 text-xs bg-background border-input"
            />
          </div>

          {/* Initial Tracking Policy Section */}
          <div className="rounded-md border border-border bg-card p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--status-amber-text)] uppercase tracking-wider font-mono text-[10px]">
                Tracking &amp; Issue Policy
              </span>
              {issueStrategy === 'FEFO' && (
                <span className="text-[10px] text-[var(--status-amber-text)] flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> FEFO requires Batch + Expiry
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label className="flex items-center gap-2 rounded border border-border bg-background p-2 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('trackingPolicy.isBatchTracked')}
                  className="rounded border-input accent-primary"
                />
                <span>Batch / Lot</span>
              </label>
              <label className="flex items-center gap-2 rounded border border-border bg-background p-2 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('trackingPolicy.isExpiryTracked')}
                  className="rounded border-input accent-primary"
                />
                <span>Expiry Date</span>
              </label>
              <label className="flex items-center gap-2 rounded border border-border bg-background p-2 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('trackingPolicy.isSerialTracked')}
                  className="rounded border-input accent-primary"
                />
                <span>Serial Number</span>
              </label>
              <label className="flex items-center gap-2 rounded border border-border bg-background p-2 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('trackingPolicy.isMfgDateTracked')}
                  className="rounded border-input accent-primary"
                />
                <span>Mfg Date</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="inv-item-issue-strategy" className="text-foreground/85">Issue Strategy</label>
                <select
                  id="inv-item-issue-strategy"
                  aria-invalid={Boolean(errors.trackingPolicy?.issueStrategy) || undefined}
                  aria-describedby={errors.trackingPolicy?.issueStrategy ? 'inv-item-strategy-err' : undefined}
                  {...register('trackingPolicy.issueStrategy')}
                  onChange={(e) => {
                    const val = e.target.value as 'FIFO' | 'FEFO' | 'LIFO' | 'MANUAL'
                    setValue('trackingPolicy.issueStrategy', val)
                    if (val === 'FEFO') {
                      setValue('trackingPolicy.isBatchTracked', true)
                      setValue('trackingPolicy.isExpiryTracked', true)
                    }
                  }}
                  className="w-full h-8 rounded border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="FIFO">FIFO (First-In, First-Out)</option>
                  <option value="FEFO">FEFO (First-Expired, First-Out)</option>
                  <option value="LIFO">LIFO (Last-In, First-Out)</option>
                  <option value="MANUAL">MANUAL Selection</option>
                </select>
                {errors.trackingPolicy?.issueStrategy && (
                  <p id="inv-item-strategy-err" role="alert" className="text-[var(--status-rose-text)] text-[11px]">
                    {errors.trackingPolicy.issueStrategy.message}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="inv-item-shelf-life" className="text-foreground/85">Min Shelf-Life on Receipt (Days)</label>
                <Input
                  id="inv-item-shelf-life"
                  type="number"
                  min={0}
                  {...register('trackingPolicy.minShelfLifeDays', { valueAsNumber: true })}
                  className="h-8 text-xs font-mono bg-background border-input"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="text-xs text-muted-foreground"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting || createMutation.isPending}
              className="text-xs bg-primary text-primary-foreground hover:bg-primary-hover font-semibold"
            >
              {createMutation.isPending ? 'Creating...' : 'Create Inventory Item'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

