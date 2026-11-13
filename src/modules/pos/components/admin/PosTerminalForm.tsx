import React, { useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  CreatePosTerminalInputSchema,
  PosAvailabilityPolicySchema,
  PosReturnWarehousePolicySchema,
  PosTerminalTypeSchema,
  PosWarehousePolicySchema,
} from '../../schemas/pos-terminals.schema'
import type { PosTerminalDto } from '../../types/pos.types'

type TerminalFormValues = z.infer<typeof CreatePosTerminalInputSchema>

export interface TerminalFormLookups {
  stores: Array<{ id: string; code: string; name: string; branchId: string; branchName: string }>
  warehouses: Array<{ id: string; code: string; name: string; branchId: string; branchName: string }>
  storeWarehouses: Array<{ storeId: string; warehouseId: string; isPrimary: boolean }>
  serviceBranches: Array<{ branchId: string; warehouseId: string }>
  priceLists: Array<{ id: string; code: string; name: string }>
  currencies: Array<{ id: number; code: string; name: string; symbol: string | null }>
  receiptTemplates: Array<{ id: string; name: string; type: string }>
}

export interface PosTerminalFormProps {
  mode: 'create' | 'edit'
  initialTerminal?: PosTerminalDto
  lookups: TerminalFormLookups
  isSubmitting?: boolean
  errorMessage?: string | null
  onSubmit: (values: TerminalFormValues, initialStatus?: 'DRAFT' | 'ACTIVE') => Promise<void> | void
  onCancel: () => void
}

export function PosTerminalForm({
  mode,
  initialTerminal,
  lookups,
  isSubmitting = false,
  errorMessage,
  onSubmit,
  onCancel,
}: PosTerminalFormProps) {
  const defaultValues: TerminalFormValues = {
    terminalCode: initialTerminal?.terminalCode ?? '',
    name: initialTerminal?.name ?? '',
    storeId: initialTerminal?.storeId ?? lookups.stores[0]?.id ?? '',
    defaultWarehouseId: initialTerminal?.assignedWarehouseId ?? '',
    terminalType: initialTerminal?.terminalType ?? 'COUNTER',
    warehouseSelectionPolicy: initialTerminal?.warehouseSelectionPolicy ?? 'DEFAULT_ONLY',
    inventoryAvailabilityPolicy: initialTerminal?.inventoryAvailabilityPolicy ?? 'BLOCK',
    returnWarehousePolicy: initialTerminal?.returnWarehousePolicy ?? 'DEFAULT_WAREHOUSE',
    alternativeWarehousePolicy:
      initialTerminal?.alternativeWarehousePolicy ?? 'ALLOW_ALLOWED_LIST',
    defaultPriceListId: initialTerminal?.defaultPriceListId ?? null,
    defaultCurrencyId: initialTerminal?.defaultCurrencyId ?? lookups.currencies[0]?.id ?? null,
    receiptTemplateId: initialTerminal?.receiptTemplateId ?? null,
    salesChannel: initialTerminal?.salesChannel ?? 'POS',
    allowCashSales: initialTerminal?.allowCashSales ?? true,
    allowCardSales: initialTerminal?.allowCardSales ?? true,
    allowReturns: initialTerminal?.allowReturns ?? true,
    allowDiscounts: initialTerminal?.allowDiscounts ?? true,
    allowOfflineSales: initialTerminal?.allowOfflineSales ?? false,
    receiptHeader: initialTerminal?.receiptHeader ?? '',
    receiptFooter: initialTerminal?.receiptFooter ?? '',
    ipAddress: initialTerminal?.ipAddress ?? '',
  }

  const form = useForm<TerminalFormValues>({
    resolver: zodResolver(CreatePosTerminalInputSchema),
    defaultValues,
  })

  const selectedStoreId = form.watch('storeId')
  const selectedStore = lookups.stores.find((s) => s.id === selectedStoreId)

  const eligibleWarehouses = useMemo(() => {
    if (!selectedStore) return lookups.warehouses
    const explicitStoreLinks = lookups.storeWarehouses.filter(
      (sw) => sw.storeId === selectedStore.id
    )
    const serviceLinks = lookups.serviceBranches.filter(
      (sb) => sb.branchId === selectedStore.branchId
    )
    const explicitIds = new Set([
      ...explicitStoreLinks.map((sw) => sw.warehouseId),
      ...serviceLinks.map((sb) => sb.warehouseId),
    ])

    if (explicitStoreLinks.length > 0) {
      return lookups.warehouses.filter((w) => explicitIds.has(w.id))
    }

    return lookups.warehouses.filter(
      (w) => w.branchId === selectedStore.branchId || explicitIds.has(w.id)
    )
  }, [lookups, selectedStore])

  const submitWithStatus = (initialStatus?: 'DRAFT' | 'ACTIVE') =>
    form.handleSubmit(async (values) => {
      await onSubmit(values, initialStatus)
    })

  return (
    <form className="space-y-6" onSubmit={submitWithStatus('DRAFT')}>
      {errorMessage && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-300">
          {errorMessage}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Identity & Location</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="terminalCode">Terminal Code</Label>
            <Input
              id="terminalCode"
              placeholder="POS-01"
              {...form.register('terminalCode')}
            />
            {form.formState.errors.terminalCode && (
              <p className="text-xs text-rose-400">{form.formState.errors.terminalCode.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="name">Terminal Name</Label>
            <Input id="name" placeholder="Front Counter 1" {...form.register('name')} />
            {form.formState.errors.name && (
              <p className="text-xs text-rose-400">{form.formState.errors.name.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="storeId">Store (Branch derived automatically)</Label>
            <select
              id="storeId"
              disabled={mode === 'edit'}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              {...form.register('storeId')}
            >
              {lookups.stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.branchName})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="defaultWarehouseId">Default Warehouse</Label>
            <select
              id="defaultWarehouseId"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              {...form.register('defaultWarehouseId')}
            >
              <option value="">Select warehouse...</option>
              {eligibleWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.code})
                </option>
              ))}
            </select>
            {form.formState.errors.defaultWarehouseId && (
              <p className="text-xs text-rose-400">
                {form.formState.errors.defaultWarehouseId.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="terminalType">Terminal Type</Label>
            <select
              id="terminalType"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              {...form.register('terminalType')}
            >
              {PosTerminalTypeSchema.options.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="ipAddress">Assigned Static IP (optional)</Label>
            <Input id="ipAddress" placeholder="192.168.10.25" {...form.register('ipAddress')} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Inventory & Fulfillment Policies</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="warehouseSelectionPolicy">Warehouse Selection Policy</Label>
            <select
              id="warehouseSelectionPolicy"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              {...form.register('warehouseSelectionPolicy')}
            >
              {PosWarehousePolicySchema.options.map((o) => (
                <option key={o} value={o}>
                  {o.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="inventoryAvailabilityPolicy">Stock Shortage Policy</Label>
            <select
              id="inventoryAvailabilityPolicy"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              {...form.register('inventoryAvailabilityPolicy')}
            >
              {PosAvailabilityPolicySchema.options.map((o) => (
                <option key={o} value={o}>
                  {o.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="returnWarehousePolicy">Return Destination Policy</Label>
            <select
              id="returnWarehousePolicy"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              {...form.register('returnWarehousePolicy')}
            >
              {PosReturnWarehousePolicySchema.options.map((o) => (
                <option key={o} value={o}>
                  {o.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="defaultPriceListId">Default Price List</Label>
            <select
              id="defaultPriceListId"
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
              value={form.watch('defaultPriceListId') ?? ''}
              onChange={(e) => form.setValue('defaultPriceListId', e.target.value || null)}
            >
              <option value="">Company Standard Pricing</option>
              {lookups.priceLists.map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.name} ({pl.code})
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Capabilities & Receipt Customization</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ['allowCashSales', 'Allow Cash Sales'],
                ['allowCardSales', 'Allow Card Sales'],
                ['allowReturns', 'Allow Returns'],
                ['allowDiscounts', 'Allow Manual Discounts'],
                ['allowOfflineSales', 'Allow Offline Queue'],
              ] as const
            ).map(([field, label]) => (
              <div
                key={field}
                className="flex items-center justify-between rounded-lg border border-border px-3 py-2"
              >
                <Label htmlFor={field} className="cursor-pointer text-sm font-normal">
                  {label}
                </Label>
                <Switch
                  id={field}
                  checked={Boolean(form.watch(field))}
                  onCheckedChange={(v) => form.setValue(field, v)}
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="receiptHeader">Receipt Header Note</Label>
              <Textarea id="receiptHeader" rows={2} {...form.register('receiptHeader')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="receiptFooter">Receipt Footer Note</Label>
              <Textarea id="receiptFooter" rows={2} {...form.register('receiptFooter')} />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </Button>
        {mode === 'create' ? (
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => void submitWithStatus('DRAFT')()}
            >
              Save as Draft
            </Button>
            <Button
              type="button"
              disabled={isSubmitting}
              onClick={() => void submitWithStatus('ACTIVE')()}
            >
              Create & Activate
            </Button>
          </>
        ) : (
          <Button type="submit" disabled={isSubmitting}>
            Save Terminal Changes
          </Button>
        )}
      </div>
    </form>
  )
}
