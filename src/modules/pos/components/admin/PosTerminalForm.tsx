import React, { useMemo } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileText,
  Info,
  Loader2,
  Lock,
  Monitor,
  Percent,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Tag,
  Users,
  Warehouse,
  WifiOff,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Combobox, type ComboboxOption } from '@/components/ui/combobox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { PosStatusBadge } from '../PosErrorBoundary'
import {
  CreatePosTerminalInputSchema,
  PosAvailabilityPolicySchema,
  PosReturnWarehousePolicySchema,
  PosTerminalTypeSchema,
  PosWarehousePolicySchema,
} from '../../schemas/pos-terminals.schema'
import type { PosTerminalDto, PosTerminalPriceListSummaryDto } from '../../types/pos.types'

type TerminalFormValues = z.infer<typeof CreatePosTerminalInputSchema>

export interface TerminalFormLookups {
  stores: Array<{ id: string; code: string; name: string; branchId: string; branchName: string }>
  warehouses: Array<{ id: string; code: string; name: string; branchId: string; branchName: string }>
  storeWarehouses: Array<{ storeId: string; warehouseId: string; isPrimary: boolean }>
  serviceBranches: Array<{ branchId: string; warehouseId: string }>
  priceLists: PosTerminalPriceListSummaryDto[]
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

const TERMINAL_TYPE_META: Record<string, { label: string; hint: string }> = {
  COUNTER: { label: 'Counter Register', hint: 'Standard fixed cashier checkout station' },
  MOBILE: { label: 'Mobile POS', hint: 'Handheld roaming sales & line-busting device' },
  TABLET: { label: 'Tablet POS', hint: 'Compact tablet register stand' },
  SELF_SERVICE: { label: 'Self-Service Kiosk', hint: 'Customer-facing self-checkout terminal' },
}

const WAREHOUSE_POLICY_META: Record<string, { label: string; hint: string }> = {
  DEFAULT_ONLY: {
    label: 'Default Warehouse Only',
    hint: 'All sales fulfill strictly from the assigned default warehouse.',
  },
  ALLOW_ALLOWED_LIST: {
    label: 'Allow Authorized Warehouses',
    hint: 'Cashiers can fulfill from any warehouse on the terminal allowlist.',
  },
  REQUIRE_APPROVAL_NON_DEFAULT: {
    label: 'Require Approval for Non-Default',
    hint: 'Supervisor approval required whenever fulfilling from an alternate warehouse.',
  },
}

const AVAILABILITY_POLICY_META: Record<string, { label: string; hint: string }> = {
  BLOCK: {
    label: 'Block When Out of Stock',
    hint: 'Prevent checkout if sellable stock (On Hand - Reserved - Safety) is insufficient.',
  },
  MANAGER_APPROVAL: {
    label: 'Require Manager Approval',
    hint: 'Allow override on low/zero stock only with supervisor PIN or approval.',
  },
  ALTERNATIVE_WAREHOUSE: {
    label: 'Fulfill from Alternate Warehouse',
    hint: 'Automatically source shortfall from authorized fallback warehouses.',
  },
  BACKORDER: {
    label: 'Create Backorder / Reservation',
    hint: 'Complete sale and queue backorder fulfillment for missing units.',
  },
  ALLOW_NEGATIVE: {
    label: 'Allow Negative Stock',
    hint: 'Permit sale to post even when stock balance drops below zero.',
  },
}

const RETURN_POLICY_META: Record<string, { label: string; hint: string }> = {
  DEFAULT_WAREHOUSE: {
    label: 'Default Warehouse',
    hint: 'Restock returned goods into the terminal default warehouse.',
  },
  ORIGINAL_SALE_WAREHOUSE: {
    label: 'Original Sale Warehouse',
    hint: 'Return items back to the warehouse that originally fulfilled the sale.',
  },
  ANY_ALLOWED_WAREHOUSE: {
    label: 'Any Allowed Warehouse',
    hint: 'Operator selects any warehouse in the terminal allowlist.',
  },
  QUARANTINE_WAREHOUSE: {
    label: 'Quarantine / Inspection Warehouse',
    hint: 'Route returns into quarantine pending quality inspection.',
  },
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
  const navigate = useNavigate()

  const defaultValues: TerminalFormValues = useMemo(
    () => ({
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
    }),
    [initialTerminal, lookups.currencies, lookups.stores]
  )

  const form = useForm<TerminalFormValues>({
    resolver: zodResolver(CreatePosTerminalInputSchema),
    defaultValues,
  })

  const watchedValues = form.watch()
  const selectedStoreId = watchedValues.storeId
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

  const selectedWarehouse = useMemo(
    () =>
      eligibleWarehouses.find((w) => w.id === watchedValues.defaultWarehouseId) ??
      lookups.warehouses.find((w) => w.id === watchedValues.defaultWarehouseId) ??
      null,
    [eligibleWarehouses, lookups.warehouses, watchedValues.defaultWarehouseId]
  )

  const selectedActivePriceList = useMemo(
    () => lookups.priceLists.find((pl) => pl.id === watchedValues.defaultPriceListId) ?? null,
    [lookups.priceLists, watchedValues.defaultPriceListId]
  )

  const savedInactivePriceList = useMemo(() => {
    if (
      mode === 'edit' &&
      watchedValues.defaultPriceListId &&
      !selectedActivePriceList &&
      initialTerminal?.defaultPriceListId === watchedValues.defaultPriceListId
    ) {
      return initialTerminal.defaultPriceListInfo ?? null
    }
    return null
  }, [mode, watchedValues.defaultPriceListId, selectedActivePriceList, initialTerminal])

  const selectedCurrency = useMemo(
    () => lookups.currencies.find((c) => c.id === watchedValues.defaultCurrencyId) ?? null,
    [lookups.currencies, watchedValues.defaultCurrencyId]
  )

  const storeOptions = useMemo<ComboboxOption[]>(
    () =>
      lookups.stores.map((s) => ({
        value: s.id,
        label: s.name,
        subLabel: `${s.code} · ${s.branchName}`,
        keywords: [s.code, s.name, s.branchName],
      })),
    [lookups.stores]
  )

  const warehouseOptions = useMemo<ComboboxOption[]>(
    () =>
      eligibleWarehouses.map((w) => ({
        value: w.id,
        label: w.name,
        subLabel: `${w.code} · ${w.branchName}`,
        badge: lookups.storeWarehouses.some(
          (sw) => sw.storeId === selectedStoreId && sw.warehouseId === w.id && sw.isPrimary
        )
          ? 'Primary'
          : undefined,
        keywords: [w.code, w.name, w.branchName],
      })),
    [eligibleWarehouses, lookups.storeWarehouses, selectedStoreId]
  )

  const priceListOptions = useMemo<ComboboxOption[]>(
    () =>
      lookups.priceLists.map((pl) => {
        const effDate = pl.effectiveFrom
          ? new Date(pl.effectiveFrom).toLocaleDateString()
          : 'Active'
        return {
          value: pl.id,
          label: `${pl.name} (${pl.code})`,
          subLabel: `v${pl.activeVersionNumber ?? 1} · ${pl.currencyCode ?? 'N/A'} · ${pl.pricedItemsCount} items · Eff. ${effDate}`,
          badge: pl.isDefault ? `${pl.type} · Default` : pl.type,
          keywords: [pl.code, pl.name, pl.type, pl.currencyCode ?? ''],
        }
      }),
    [lookups.priceLists]
  )

  const currencyOptions = useMemo<ComboboxOption[]>(
    () =>
      lookups.currencies.map((c) => ({
        value: String(c.id),
        label: `${c.code} — ${c.name}`,
        badge: c.symbol || undefined,
        keywords: [c.code, c.name, c.symbol ?? ''],
      })),
    [lookups.currencies]
  )

  const templateOptions = useMemo<ComboboxOption[]>(
    () =>
      lookups.receiptTemplates.map((t) => ({
        value: t.id,
        label: t.name,
        badge: t.type,
        keywords: [t.name, t.type],
      })),
    [lookups.receiptTemplates]
  )

  const capabilityItems = [
    {
      field: 'allowCashSales' as const,
      label: 'Cash Tender Sales',
      hint: 'Accept physical cash and drawer change calculation',
      icon: Banknote,
    },
    {
      field: 'allowCardSales' as const,
      label: 'Card & Terminal Sales',
      hint: 'Accept debit/credit card payments & references',
      icon: CreditCard,
    },
    {
      field: 'allowReturns' as const,
      label: 'POS Returns & Exchanges',
      hint: 'Process customer refunds & exchanges at this counter',
      icon: RotateCcw,
    },
    {
      field: 'allowDiscounts' as const,
      label: 'Manual Line Discounts',
      hint: 'Permit cashiers to apply discounts within role limits',
      icon: Percent,
    },
    {
      field: 'allowOfflineSales' as const,
      label: 'Offline Queue Mode',
      hint: 'Queue sales locally when internet connection drops',
      icon: WifiOff,
    },
  ]

  const enabledCapabilitiesCount = capabilityItems.filter((c) => Boolean(watchedValues[c.field])).length

  const submitWithStatus = (initialStatus?: 'DRAFT' | 'ACTIVE') =>
    form.handleSubmit(async (values) => {
      await onSubmit(values, initialStatus)
    })

  return (
    <form className="space-y-6 pb-24" onSubmit={submitWithStatus('DRAFT')}>
      {errorMessage && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Unable to Save Terminal Configuration</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Main Configuration Column */}
        <div className="space-y-6 lg:col-span-8">
          {/* 1. Identity & Store Assignment */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500">
                  <Monitor className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base">Identity &amp; Store Assignment</CardTitle>
                  <CardDescription className="text-xs">
                    Register code, store ownership, default fulfillment warehouse, and hardware type.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="terminalCode">Terminal Code</Label>
                <Input
                  id="terminalCode"
                  placeholder="POS-01"
                  className="font-mono uppercase"
                  {...form.register('terminalCode')}
                />
                {form.formState.errors.terminalCode && (
                  <p className="text-xs text-rose-400">
                    {form.formState.errors.terminalCode.message}
                  </p>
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
                <Label htmlFor="storeId" className="flex items-center gap-1.5">
                  <span>Store (Branch derived automatically)</span>
                  {mode === 'edit' && <Lock className="h-3 w-3 text-muted-foreground" />}
                </Label>
                <Combobox
                  id="storeId"
                  options={storeOptions}
                  value={watchedValues.storeId}
                  disabled={mode === 'edit'}
                  onChange={(val) => {
                    form.setValue('storeId', val, { shouldDirty: true, shouldValidate: true })
                    form.setValue('defaultWarehouseId', '', {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }}
                  placeholder="Select store..."
                  searchPlaceholder="Search store or branch..."
                />
                {mode === 'edit' && (
                  <p className="text-[11px] text-muted-foreground">
                    Store ownership is locked after terminal creation to preserve audit history.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="defaultWarehouseId">Default Warehouse</Label>
                <Combobox
                  id="defaultWarehouseId"
                  options={warehouseOptions}
                  value={watchedValues.defaultWarehouseId}
                  onChange={(val) =>
                    form.setValue('defaultWarehouseId', val, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  placeholder="Select default warehouse..."
                  searchPlaceholder="Search authorized warehouses..."
                  emptyText="No authorized warehouses found for this store."
                  error={Boolean(form.formState.errors.defaultWarehouseId)}
                />
                {form.formState.errors.defaultWarehouseId && (
                  <p className="text-xs text-rose-400">
                    {form.formState.errors.defaultWarehouseId.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="terminalType">Terminal Type</Label>
                <Select
                  value={watchedValues.terminalType}
                  onValueChange={(val) =>
                    form.setValue('terminalType', val as TerminalFormValues['terminalType'], {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger id="terminalType">
                    <SelectValue placeholder="Select terminal type" />
                  </SelectTrigger>
                  <SelectContent>
                    {PosTerminalTypeSchema.options.map((t) => (
                      <SelectItem key={t} value={t}>
                        {TERMINAL_TYPE_META[t]?.label ?? t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {TERMINAL_TYPE_META[watchedValues.terminalType]?.hint}
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="ipAddress">Assigned Static IP (optional)</Label>
                <Input
                  id="ipAddress"
                  className="font-mono"
                  placeholder="192.168.10.25"
                  {...form.register('ipAddress')}
                />
              </div>
            </CardContent>
          </Card>

          {/* 2. Pricing & Commercial Defaults */}
          <Card className="border-amber-500/20">
            <CardHeader className="pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                    <Tag className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Pricing &amp; Commercial Defaults</CardTitle>
                    <CardDescription className="text-xs">
                      Only active, non-archived Price Lists with an effective published version are
                      eligible for live POS pricing.
                    </CardDescription>
                  </div>
                </div>
                <Badge variant="outline" className="text-[11px]">
                  {lookups.priceLists.length} Active List{lookups.priceLists.length === 1 ? '' : 's'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {savedInactivePriceList && !savedInactivePriceList.isEffectiveActive && (
                <Alert variant="warning">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>
                    Previously assigned Price List is no longer active &amp; published
                  </AlertTitle>
                  <AlertDescription className="space-y-2">
                    <p>
                      This terminal currently references{' '}
                      <strong>
                        {savedInactivePriceList.name} ({savedInactivePriceList.code})
                      </strong>
                      , which is{' '}
                      {savedInactivePriceList.archivedAt
                        ? 'archived'
                        : savedInactivePriceList.status !== 'ACTIVE'
                          ? `status ${savedInactivePriceList.status}`
                          : 'missing an effective published version'}
                      . Select an active replacement below or clear to use Company Standard Pricing.
                    </p>
                  </AlertDescription>
                </Alert>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="defaultPriceListId">Default Price List (Active &amp; Published Only)</Label>
                  <Combobox
                    id="defaultPriceListId"
                    options={priceListOptions}
                    value={watchedValues.defaultPriceListId ?? ''}
                    allowClear
                    clearLabel="Company Standard Pricing (Auto-Resolve via Scope Hierarchy)"
                    onChange={(val) =>
                      form.setValue('defaultPriceListId', val || null, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    placeholder="Company Standard Pricing (Auto-Resolve)"
                    searchPlaceholder="Search active price lists by name, code, or currency..."
                    emptyText="No active published price lists available."
                    footerAction={{
                      label: 'Manage Price Lists & Versions',
                      icon: <ExternalLink className="h-3.5 w-3.5" />,
                      onClick: () => void navigate({ to: '/products/price-lists' }),
                    }}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Applied at terminal scope (Rank 500): overrides store/branch/company pricing,
                    while customer and customer-group price lists still take precedence at checkout.
                  </p>
                </div>

                {selectedActivePriceList && (
                  <div className="md:col-span-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                          <span className="font-semibold text-sm text-foreground">
                            {selectedActivePriceList.name}
                          </span>
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {selectedActivePriceList.code}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            {selectedActivePriceList.type}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground pt-0.5">
                          <span>
                            Version:{' '}
                            <strong className="text-foreground">
                              v{selectedActivePriceList.activeVersionNumber ?? 1}
                            </strong>
                          </span>
                          <span>
                            Currency:{' '}
                            <strong className="text-foreground">
                              {selectedActivePriceList.currencyCode || 'N/A'}
                            </strong>
                          </span>
                          <span>
                            Tax Mode:{' '}
                            <strong className="text-foreground">
                              {selectedActivePriceList.taxInclusive ? 'Tax Inclusive' : 'Tax Exclusive'}
                            </strong>
                          </span>
                          <span>
                            Priced Items:{' '}
                            <strong className="text-foreground">
                              {selectedActivePriceList.pricedItemsCount}
                            </strong>
                          </span>
                          {selectedActivePriceList.effectiveFrom && (
                            <span>
                              Effective:{' '}
                              <strong className="text-foreground">
                                {new Date(selectedActivePriceList.effectiveFrom).toLocaleDateString()}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>
                      <Button variant="outline" size="sm" asChild className="h-7 text-xs">
                        <Link
                          to="/products/price-lists/$priceListId/items"
                          params={{ priceListId: selectedActivePriceList.id }}
                        >
                          <ExternalLink className="mr-1.5 h-3 w-3" />
                          View Items
                        </Link>
                      </Button>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="defaultCurrencyId">Default Terminal Currency</Label>
                  <Combobox
                    id="defaultCurrencyId"
                    options={currencyOptions}
                    value={
                      watchedValues.defaultCurrencyId !== null &&
                      watchedValues.defaultCurrencyId !== undefined
                        ? String(watchedValues.defaultCurrencyId)
                        : ''
                    }
                    allowClear
                    clearLabel="Inherit from Price List / POS Settings"
                    onChange={(val) =>
                      form.setValue('defaultCurrencyId', val ? Number(val) : null, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    placeholder="Select default currency..."
                    searchPlaceholder="Search currency code or name..."
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="salesChannel">Sales Channel Code</Label>
                  <Input
                    id="salesChannel"
                    className="font-mono uppercase"
                    placeholder="POS"
                    {...form.register('salesChannel')}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Commercial channel identifier used for pricing &amp; analytics (default: POS).
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 3. Inventory & Fulfillment Policies */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
                  <SlidersHorizontal className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base">Inventory &amp; Fulfillment Policies</CardTitle>
                  <CardDescription className="text-xs">
                    Control warehouse selection, stock shortage behavior, and return routing.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="warehouseSelectionPolicy">Warehouse Selection Policy</Label>
                <Select
                  value={watchedValues.warehouseSelectionPolicy}
                  onValueChange={(val) =>
                    form.setValue(
                      'warehouseSelectionPolicy',
                      val as TerminalFormValues['warehouseSelectionPolicy'],
                      { shouldDirty: true, shouldValidate: true }
                    )
                  }
                >
                  <SelectTrigger id="warehouseSelectionPolicy">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PosWarehousePolicySchema.options.map((o) => (
                      <SelectItem key={o} value={o}>
                        {WAREHOUSE_POLICY_META[o]?.label ?? o.replace(/_/g, ' ')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {WAREHOUSE_POLICY_META[watchedValues.warehouseSelectionPolicy]?.hint}
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="alternativeWarehousePolicy">Alternative Warehouse Policy</Label>
                <Select
                  value={watchedValues.alternativeWarehousePolicy}
                  onValueChange={(val) =>
                    form.setValue(
                      'alternativeWarehousePolicy',
                      val as TerminalFormValues['alternativeWarehousePolicy'],
                      { shouldDirty: true, shouldValidate: true }
                    )
                  }
                >
                  <SelectTrigger id="alternativeWarehousePolicy">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PosWarehousePolicySchema.options.map((o) => (
                      <SelectItem key={o} value={o}>
                        {WAREHOUSE_POLICY_META[o]?.label ?? o.replace(/_/g, ' ')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  Controls how fallback warehouses are used when default stock is depleted.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="inventoryAvailabilityPolicy">Stock Shortage Policy</Label>
                <Select
                  value={watchedValues.inventoryAvailabilityPolicy}
                  onValueChange={(val) =>
                    form.setValue(
                      'inventoryAvailabilityPolicy',
                      val as TerminalFormValues['inventoryAvailabilityPolicy'],
                      { shouldDirty: true, shouldValidate: true }
                    )
                  }
                >
                  <SelectTrigger id="inventoryAvailabilityPolicy">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PosAvailabilityPolicySchema.options.map((o) => (
                      <SelectItem key={o} value={o}>
                        {AVAILABILITY_POLICY_META[o]?.label ?? o.replace(/_/g, ' ')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {AVAILABILITY_POLICY_META[watchedValues.inventoryAvailabilityPolicy]?.hint}
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="returnWarehousePolicy">Return Destination Policy</Label>
                <Select
                  value={watchedValues.returnWarehousePolicy}
                  onValueChange={(val) =>
                    form.setValue(
                      'returnWarehousePolicy',
                      val as TerminalFormValues['returnWarehousePolicy'],
                      { shouldDirty: true, shouldValidate: true }
                    )
                  }
                >
                  <SelectTrigger id="returnWarehousePolicy">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PosReturnWarehousePolicySchema.options.map((o) => (
                      <SelectItem key={o} value={o}>
                        {RETURN_POLICY_META[o]?.label ?? o.replace(/_/g, ' ')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {RETURN_POLICY_META[watchedValues.returnWarehousePolicy]?.hint}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* 4. Capabilities & Receipt Customization */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base">Capabilities &amp; Receipt Customization</CardTitle>
                  <CardDescription className="text-xs">
                    Toggle tender &amp; register permissions and customize printed customer receipts.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {capabilityItems.map(({ field, label, hint, icon: Icon }) => {
                  const checked = Boolean(watchedValues[field])
                  return (
                    <div
                      key={field}
                      className={cn(
                        'flex items-start justify-between gap-3 rounded-lg border p-3 transition-colors',
                        checked
                          ? 'border-amber-500/35 bg-amber-500/5'
                          : 'border-border bg-background/40'
                      )}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Icon
                          className={cn(
                            'mt-0.5 h-4 w-4 shrink-0',
                            checked ? 'text-amber-400' : 'text-muted-foreground'
                          )}
                        />
                        <div className="min-w-0">
                          <Label
                            htmlFor={field}
                            className="cursor-pointer text-sm font-medium leading-none"
                          >
                            {label}
                          </Label>
                          <p className="mt-1 text-[11px] text-muted-foreground leading-snug">
                            {hint}
                          </p>
                        </div>
                      </div>
                      <Switch
                        id={field}
                        checked={checked}
                        onCheckedChange={(v) =>
                          form.setValue(field, v, { shouldDirty: true, shouldValidate: true })
                        }
                      />
                    </div>
                  )
                })}
              </div>

              <Separator />

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="receiptTemplateId">Receipt Layout Template</Label>
                  <Combobox
                    id="receiptTemplateId"
                    options={templateOptions}
                    value={watchedValues.receiptTemplateId ?? ''}
                    allowClear
                    clearLabel="Company Default Receipt Layout"
                    onChange={(val) =>
                      form.setValue('receiptTemplateId', val || null, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    placeholder="Company Default Receipt Layout"
                    searchPlaceholder="Search invoice/receipt templates..."
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="receiptHeader">Receipt Header Note</Label>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {(watchedValues.receiptHeader ?? '').length}/1000
                      </span>
                    </div>
                    <Textarea
                      id="receiptHeader"
                      rows={3}
                      placeholder="Welcome to our store! Tax Reg #..."
                      {...form.register('receiptHeader')}
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="receiptFooter">Receipt Footer Note</Label>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {(watchedValues.receiptFooter ?? '').length}/1000
                      </span>
                    </div>
                    <Textarea
                      id="receiptFooter"
                      rows={3}
                      placeholder="Thank you for shopping! Returns accepted within 14 days with receipt."
                      {...form.register('receiptFooter')}
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Sticky Live Summary & Quick Actions Rail */}
        <div className="space-y-4 lg:col-span-4 lg:sticky lg:top-6">
          <Card className="border-border/80">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-amber-400" />
                  Live Configuration Summary
                </CardTitle>
                {initialTerminal && <PosStatusBadge status={initialTerminal.status} />}
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="rounded-md bg-muted/40 p-2.5 space-y-1">
                <div className="font-mono font-semibold text-sm text-foreground">
                  {watchedValues.terminalCode || 'NEW-TERMINAL'}
                </div>
                <div className="text-muted-foreground truncate">
                  {watchedValues.name || 'Untitled Terminal'}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Store className="h-3.5 w-3.5" /> Store
                  </span>
                  <span className="font-medium text-right truncate max-w-[180px]">
                    {selectedStore ? `${selectedStore.name}` : 'Unassigned'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Warehouse className="h-3.5 w-3.5" /> Warehouse
                  </span>
                  <span className="font-medium text-right truncate max-w-[180px]">
                    {selectedWarehouse
                      ? `${selectedWarehouse.name} (${selectedWarehouse.code})`
                      : 'Not selected'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5" /> Price List
                  </span>
                  <span className="font-medium text-right truncate max-w-[180px]">
                    {selectedActivePriceList ? (
                      <span className="text-emerald-400">{selectedActivePriceList.code}</span>
                    ) : savedInactivePriceList ? (
                      <span className="text-amber-400">
                        {savedInactivePriceList.code} (Inactive)
                      </span>
                    ) : (
                      'Company Standard'
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Currency</span>
                  <span className="font-mono font-medium">
                    {selectedActivePriceList?.currencyCode || selectedCurrency?.code || 'Inherit'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Shortage Policy</span>
                  <Badge variant="outline" className="text-[10px]">
                    {watchedValues.inventoryAvailabilityPolicy.replace(/_/g, ' ')}
                  </Badge>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Capabilities</span>
                  <span className="font-medium">
                    {enabledCapabilitiesCount} / {capabilityItems.length} enabled
                  </span>
                </div>
              </div>

              <Separator />

              <div className="flex items-start gap-2 rounded-md border border-border/60 bg-muted/20 p-2 text-[11px] text-muted-foreground">
                <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-sky-400" />
                <span>
                  Changes apply immediately to newly opened and active POS sessions on this
                  terminal.
                </span>
              </div>
            </CardContent>
          </Card>

          {mode === 'edit' && initialTerminal && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Terminal Resources</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-2">
                <Button variant="outline" size="sm" className="justify-start" asChild>
                  <Link
                    to="/pos/admin/terminals/$terminalId/warehouses"
                    params={{ terminalId: initialTerminal.id }}
                  >
                    <Warehouse className="mr-2 h-3.5 w-3.5 text-sky-400" />
                    Manage Warehouses (
                    {initialTerminal.warehouses?.filter((w) => w.isActive).length ?? 0})
                  </Link>
                </Button>
                <Button variant="outline" size="sm" className="justify-start" asChild>
                  <Link
                    to="/pos/admin/terminals/$terminalId/employees"
                    params={{ terminalId: initialTerminal.id }}
                  >
                    <Users className="mr-2 h-3.5 w-3.5 text-emerald-400" />
                    Manage Assigned Staff ({initialTerminal.employees?.length ?? 0})
                  </Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="sticky bottom-3 z-30 rounded-xl border border-border bg-background/95 px-4 py-3 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/85">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            {form.formState.isDirty ? (
              <Badge
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 text-amber-400"
              >
                Unsaved changes
              </Badge>
            ) : (
              <span className="text-muted-foreground">All changes synced</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'edit' && form.formState.isDirty && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isSubmitting}
                onClick={() => form.reset(defaultValues)}
              >
                Reset
              </Button>
            )}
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
                  {isSubmitting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  Save as Draft
                </Button>
                <Button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void submitWithStatus('ACTIVE')()}
                >
                  {isSubmitting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  Create &amp; Activate
                </Button>
              </>
            ) : (
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" />
                )}
                Save Terminal Changes
              </Button>
            )}
          </div>
        </div>
      </div>
    </form>
  )
}
