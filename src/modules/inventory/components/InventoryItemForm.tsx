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
            <PackagePlus className="h-4 w-4 text-amber-400" />
            Onboard Master Inventory Item
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Bind a stockable product variant 1:1 to an authoritative inventory item master record and configure tracking governance.
          </DialogDescription>
        </DialogHeader>

        {serverError && (
          <div className="flex items-center gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{serverError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 text-xs">
          {/* Product Variant Selector */}
          <div className="space-y-1.5">
            <label className="font-semibold text-foreground/85">
              Stockable Product Variant <span className="text-rose-400">*</span>
            </label>
            <select
              {...register('productVariantId')}
              onChange={(e) => handleVariantSelect(e.target.value)}
              disabled={lookupsLoading}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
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
              <p className="text-rose-400 text-[11px]">{errors.productVariantId.message}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Inventory Code */}
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground/85">
                Inventory Code <span className="text-rose-400">*</span>
              </label>
              <Input
                {...register('inventoryCode')}
                placeholder="INV-ESP-001"
                className="h-8 text-xs font-mono bg-background border-border"
              />
              {errors.inventoryCode && (
                <p className="text-rose-400 text-[11px]">{errors.inventoryCode.message}</p>
              )}
            </div>

            {/* Stock UOM */}
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground/85">
                Stock Unit of Measure <span className="text-rose-400">*</span>
              </label>
              <select
                {...register('stockUomId')}
                className="w-full h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="">Select Stock UOM...</option>
                {(lookups?.uoms ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.code} — {u.name}
                  </option>
                ))}
              </select>
              {errors.stockUomId && (
                <p className="text-rose-400 text-[11px]">{errors.stockUomId.message}</p>
              )}
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <label className="font-semibold text-foreground/85">Operational Description / Notes</label>
            <Input
              {...register('description')}
              placeholder="Handling instructions, packaging notes, or internal reference..."
              className="h-8 text-xs bg-background border-border"
            />
          </div>

          {/* Initial Tracking Policy Section */}
          <div className="rounded-md border border-border bg-card p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-amber-400 uppercase tracking-wider font-mono text-[10px]">
                Tracking &amp; Issue Policy
              </span>
              {issueStrategy === 'FEFO' && (
                <span className="text-[10px] text-amber-300 flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" /> FEFO requires Batch + Expiry
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <label className="flex items-center gap-2 rounded border border-border bg-background p-2 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('trackingPolicy.isBatchTracked')}
                  className="rounded border-slate-600"
                />
                <span>Batch / Lot</span>
              </label>
              <label className="flex items-center gap-2 rounded border border-border bg-background p-2 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('trackingPolicy.isExpiryTracked')}
                  className="rounded border-slate-600"
                />
                <span>Expiry Date</span>
              </label>
              <label className="flex items-center gap-2 rounded border border-border bg-background p-2 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('trackingPolicy.isSerialTracked')}
                  className="rounded border-slate-600"
                />
                <span>Serial Number</span>
              </label>
              <label className="flex items-center gap-2 rounded border border-border bg-background p-2 cursor-pointer">
                <input
                  type="checkbox"
                  {...register('trackingPolicy.isMfgDateTracked')}
                  className="rounded border-slate-600"
                />
                <span>Mfg Date</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-foreground/85">Issue Strategy</label>
                <select
                  {...register('trackingPolicy.issueStrategy')}
                  onChange={(e) => {
                    const val = e.target.value as 'FIFO' | 'FEFO' | 'LIFO' | 'MANUAL'
                    setValue('trackingPolicy.issueStrategy', val)
                    if (val === 'FEFO') {
                      setValue('trackingPolicy.isBatchTracked', true)
                      setValue('trackingPolicy.isExpiryTracked', true)
                    }
                  }}
                  className="w-full h-8 rounded border border-border bg-background px-2 text-xs text-foreground"
                >
                  <option value="FIFO">FIFO (First-In, First-Out)</option>
                  <option value="FEFO">FEFO (First-Expired, First-Out)</option>
                  <option value="LIFO">LIFO (Last-In, First-Out)</option>
                  <option value="MANUAL">MANUAL Selection</option>
                </select>
                {errors.trackingPolicy?.issueStrategy && (
                  <p className="text-rose-400 text-[11px]">
                    {errors.trackingPolicy.issueStrategy.message}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-foreground/85">Min Shelf-Life on Receipt (Days)</label>
                <Input
                  type="number"
                  min={0}
                  {...register('trackingPolicy.minShelfLifeDays', { valueAsNumber: true })}
                  className="h-8 text-xs font-mono bg-background border-border"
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

