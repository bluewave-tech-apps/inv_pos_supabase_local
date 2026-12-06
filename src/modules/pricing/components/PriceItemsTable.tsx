/**
 * Price Items Table & Management Component
 * Feature: 012-price-list-engine
 * @module modules/pricing/components/PriceItemsTable
 */

import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  Search,
  Plus,
  Layers,
  Edit2,
  Trash2,
  Lock,
  Tag,
  CheckCircle2,
  AlertCircle,
  Download,
  UploadCloud,
  Calculator,
  Package,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { VirtualCombobox, type VirtualComboboxOption } from '@/components/ui/virtual-combobox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { QuantityTiersModal } from './QuantityTiersModal'
import { scanPriceListMinimumConflictsServerFn } from '../api/minimum-price.api'
import { BulkImportDialog } from './BulkImportDialog'
import { CostPriceAdvisorModal } from './CostPriceAdvisorModal'
import { PermissionGate } from '@/modules/rbac/components/PermissionGate'
import {
  exportPriceListServerFn,
  listPricingCatalogItemsServerFn,
} from '../api/price-items.api'
import type {
  PriceListItemDTO,
  PriceListVersionDTO,
  PricingCatalogEntryDTO,
} from '../types/pricing.types'
import type { QuantityTierInput } from '../schemas/price-item.schema'

interface PriceItemsTableProps {
  version: PriceListVersionDTO
  items: PriceListItemDTO[]
  isLoading?: boolean
  onAddItem: (data: {
    productId: string
    productVariantId?: string | null
    unitOfMeasureId: string
    unitPrice: string
  }) => Promise<void>
  onUpdateItem: (id: string, data: { unitPrice: string }) => Promise<void>
  onDeleteItem: (id: string) => Promise<void>
  onSaveTiers: (itemId: string, tiers: QuantityTierInput[]) => Promise<void>
}

export function PriceItemsTable({
  version,
  items,
  isLoading,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onSaveTiers,
}: PriceItemsTableProps) {
  const { t } = useTranslation('pricing')
  const [searchTerm, setSearchTerm] = useState('')
  const [activeTierModalItem, setActiveTierModalItem] = useState<PriceListItemDTO | null>(null)
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<PriceListItemDTO | null>(null)
  const [editPrice, setEditPrice] = useState('')
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [isAdvisorOpen, setIsAdvisorOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const { data: minPriceConflicts = [] } = useQuery({
    queryKey: ['price-list-min-conflicts', version.id],
    queryFn: () =>
      scanPriceListMinimumConflictsServerFn({ data: { priceListVersionId: version.id } }),
    enabled: Boolean(version?.id),
  })
  const conflictMap = useMemo(() => {
    const m = new Map<string, { minSellingPrice: string; shortfall: string }>()
    for (const c of minPriceConflicts) {
      m.set(c.priceListItemId, {
        minSellingPrice: c.effectiveMinimumPrice,
        shortfall: c.shortfallAmount,
      })
    }
    return m
  }, [minPriceConflicts])

  const handleExport = async () => {
    setExportError(null)
    setIsExporting(true)
    try {
      const res = await exportPriceListServerFn({ data: { versionId: version.id } })
      const blob = new Blob([res.csvContent], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', res.filename)
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (err: any) {
      setExportError(err?.message || t('itemsTable.errExportFailed'))
    } finally {
      setIsExporting(false)
    }
  }

  // Add form fields
  const [catalogFilter, setCatalogFilter] = useState<'ALL' | 'PRODUCT' | 'VARIANT'>('ALL')
  const [selectedCatalogKey, setSelectedCatalogKey] = useState('')
  const [productId, setProductId] = useState('')
  const [variantId, setVariantId] = useState('')
  const [unitOfMeasureId, setUnitOfMeasureId] = useState('')
  const [unitPrice, setUnitPrice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const { data: catalogData, isLoading: isLoadingCatalog } = useQuery({
    queryKey: ['pricing-catalog-items', version.id],
    queryFn: () => listPricingCatalogItemsServerFn({ data: { versionId: version.id } }),
    enabled: isAddOpen,
  })

  const pricedUomsByKey = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const item of items) {
      const key = item.productVariantId
        ? `variant:${item.productVariantId}`
        : `product:${item.productId}`
      const existing = map.get(key) ?? []
      existing.push(item.unitOfMeasureCode || `#${item.unitOfMeasureId}`)
      map.set(key, existing)
    }
    return map
  }, [items])

  const catalogEntries = catalogData?.entries ?? []

  const catalogCounts = useMemo(() => {
    let productCount = 0
    let variantCount = 0
    for (const entry of catalogEntries) {
      if (entry.kind === 'PRODUCT') productCount++
      else variantCount++
    }
    return {
      all: catalogEntries.length,
      product: productCount,
      variant: variantCount,
    }
  }, [catalogEntries])

  const selectedCatalogEntry = useMemo<PricingCatalogEntryDTO | null>(() => {
    if (!selectedCatalogKey) return null
    return catalogEntries.find((e) => e.key === selectedCatalogKey) ?? null
  }, [catalogEntries, selectedCatalogKey])

  const catalogOptions: VirtualComboboxOption[] = useMemo(() => {
    return catalogEntries
      .filter((entry) => catalogFilter === 'ALL' || entry.kind === catalogFilter)
      .map((entry) => {
        const pricedUoms = pricedUomsByKey.get(entry.key)
        const isPriced = Boolean(pricedUoms && pricedUoms.length > 0)

        if (entry.kind === 'PRODUCT') {
          return {
            value: entry.key,
            label: `[${entry.productCode}] ${entry.productName}`,
            code: entry.sku,
            subLabel: `${t('itemsTable.skuSubLabel', {
              sku: entry.sku,
              category: entry.categoryName,
              uom: entry.baseUomCode,
            })}${isPriced ? t('itemsTable.pricedSuffix', { uoms: pricedUoms!.join(', ') }) : ''}`,
            badge: isPriced ? t('itemsTable.basePricedBadge') : t('itemsTable.baseProductBadge'),
            keywords: [
              entry.productCode,
              entry.productName,
              entry.sku,
              entry.categoryName,
              entry.productId,
              ...entry.barcodes,
            ],
          }
        }

        return {
          value: entry.key,
          label: `${entry.productName} — ${entry.variantName}`,
          code: entry.sku,
          subLabel: `SKU: ${entry.sku} • ${entry.variantCode}${
            entry.attributesSummary ? ` • ${entry.attributesSummary}` : ''
          }${isPriced ? t('itemsTable.pricedSuffix', { uoms: pricedUoms!.join(', ') }) : ''}`,
          badge: isPriced ? t('itemsTable.variantPricedBadge') : t('itemsTable.variantBadge'),
          keywords: [
            entry.productCode,
            entry.productName,
            entry.variantCode ?? '',
            entry.variantName ?? '',
            entry.sku,
            entry.categoryName,
            entry.attributesSummary ?? '',
            entry.productId,
            entry.productVariantId ?? '',
            ...entry.barcodes,
          ],
        }
      })
  }, [catalogEntries, catalogFilter, pricedUomsByKey, t])

  const uomOptions: VirtualComboboxOption[] = useMemo(() => {
    const uoms = catalogData?.uoms ?? []
    if (uoms.length === 0) return []

    const options: VirtualComboboxOption[] = []
    const addedIds = new Set<string>()

    if (selectedCatalogEntry) {
      const base = uoms.find((u) => u.id === selectedCatalogEntry.baseUomId)
      if (base) {
        addedIds.add(base.id)
        options.push({
          value: base.id,
          label: `${base.name} (${base.code})`,
          code: base.code,
          subLabel: t('itemsTable.categoryBaseSubLabel', { category: base.categoryName }),
          badge: t('itemsTable.baseUnitBadge'),
          keywords: [base.name, base.code, 'base'],
        })
      }

      const conversions = (catalogData?.conversions ?? []).filter(
        (c) =>
          c.productId === selectedCatalogEntry.productId &&
          (!c.variantId || c.variantId === selectedCatalogEntry.productVariantId)
      )

      for (const conv of conversions) {
        if (addedIds.has(conv.toUomId)) continue
        addedIds.add(conv.toUomId)
        options.push({
          value: conv.toUomId,
          label: `${conv.toUomName} (${conv.toUomCode})`,
          code: conv.toUomCode,
          subLabel: t('itemsTable.configuredConversion', {
            factor: Number(conv.conversionFactor),
          }),
          badge: `x${Number(conv.conversionFactor)}`,
          keywords: [conv.toUomName, conv.toUomCode, 'conversion'],
        })
      }
    }

    for (const u of uoms) {
      if (addedIds.has(u.id)) continue
      options.push({
        value: u.id,
        label: `${u.name} (${u.code})`,
        code: u.code,
        subLabel: t('itemsTable.categorySubLabel', { category: u.categoryName }),
        badge: u.isBaseUnit ? t('itemsTable.baseBadge') : undefined,
        keywords: [u.name, u.code, u.categoryName],
      })
    }

    return options
  }, [catalogData, selectedCatalogEntry, t])

  const isExactDuplicate = useMemo(() => {
    if (!productId || !unitOfMeasureId) return false
    return items.some(
      (item) =>
        item.productId === productId &&
        (item.productVariantId ?? '') === (variantId ?? '') &&
        item.unitOfMeasureId === unitOfMeasureId
    )
  }, [items, productId, variantId, unitOfMeasureId])

  const resetAddForm = () => {
    setCatalogFilter('ALL')
    setSelectedCatalogKey('')
    setProductId('')
    setVariantId('')
    setUnitOfMeasureId('')
    setUnitPrice('')
    setFormError(null)
  }

  const handleSelectCatalogEntry = (key: string) => {
    setSelectedCatalogKey(key)
    setFormError(null)
    if (!key) {
      setProductId('')
      setVariantId('')
      setUnitOfMeasureId('')
      return
    }
    const entry = catalogEntries.find((e) => e.key === key)
    if (!entry) return
    setProductId(entry.productId)
    setVariantId(entry.productVariantId ?? '')
    setUnitOfMeasureId(entry.baseUomId)
  }

  const isImmutable = version.status === 'PUBLISHED' || version.status === 'RETIRED'

  const filteredItems = items.filter((item) => {
    const q = searchTerm.toLowerCase()
    return (
      (item.productName && item.productName.toLowerCase().includes(q)) ||
      (item.productCode && item.productCode.toLowerCase().includes(q)) ||
      (item.sku && item.sku.toLowerCase().includes(q)) ||
      (item.variantName && item.variantName.toLowerCase().includes(q))
    )
  })

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!productId || !unitOfMeasureId || isExactDuplicate) return
    setFormError(null)
    setIsSubmitting(true)
    try {
      await onAddItem({
        productId: productId.trim(),
        productVariantId: variantId.trim() || null,
        unitOfMeasureId: unitOfMeasureId.trim(),
        unitPrice: parseFloat(unitPrice).toFixed(4),
      })
      setIsAddOpen(false)
      resetAddForm()
    } catch (err: any) {
      setFormError(err.message || t('itemsTable.errAddFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingItem) return
    setFormError(null)
    setIsSubmitting(true)
    try {
      await onUpdateItem(editingItem.id, {
        unitPrice: parseFloat(editPrice).toFixed(4),
      })
      setIsEditOpen(false)
      setEditingItem(null)
    } catch (err: any) {
      setFormError(err.message || t('itemsTable.errUpdateFailed'))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Immutability Banner */}
      {isImmutable && (
        <div className="flex items-center gap-2 p-3 bg-slate-100 border border-slate-200 rounded-lg text-slate-700 text-xs font-medium">
          <Lock className="h-4 w-4 text-muted-foreground shrink-0" />
          <span>
            {t('itemsTable.immutableBanner', {
              status: t(`versionStatus.${version.status}`, { defaultValue: version.status }),
            })}
          </span>
        </div>
      )}

      {/* Export Error Banner */}
      {exportError && (
        <div className="flex items-center justify-between gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-destructive text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{exportError}</span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs text-destructive hover:text-destructive"
            onClick={() => setExportError(null)}
          >
            {t('common.dismiss')}
          </Button>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={t('itemsTable.searchPlaceholder')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="ps-9 h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <PermissionGate permission="products.price_list.items.export">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExport}
              disabled={isExporting}
              className="gap-1.5 h-8 text-xs"
            >
              <Download className="h-3.5 w-3.5" />{' '}
              {isExporting ? t('itemsTable.exporting') : t('itemsTable.exportCsv')}
            </Button>
          </PermissionGate>

          {!isImmutable && (
            <>
              <PermissionGate permission="products.pricing.cost_suggestion.view">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsAdvisorOpen(true)}
                  className="gap-1.5 h-8 text-xs"
                >
                  <Calculator className="h-3.5 w-3.5" /> {t('itemsTable.priceAdvisorBtn')}
                </Button>
              </PermissionGate>
              <PermissionGate permission="products.price_list.items.import">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsImportOpen(true)}
                  className="gap-1.5 h-8 text-xs"
                >
                  <UploadCloud className="h-3.5 w-3.5" /> {t('itemsTable.bulkImportBtn')}
                </Button>
              </PermissionGate>
              <PermissionGate permission="products.price_list.items.create">
                <Button
                  size="sm"
                  onClick={() => {
                    resetAddForm()
                    setIsAddOpen(true)
                  }}
                  className="gap-1.5 h-8 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> {t('itemsTable.addPriceBtn')}
                </Button>
              </PermissionGate>
            </>
          )}
        </div>
      </div>

      {/* Items Table */}
      <div className="border rounded-lg bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('itemsTable.colProductVariant')}</TableHead>
              <TableHead>{t('itemsTable.colSkuBarcode')}</TableHead>
              <TableHead>{t('itemsTable.colUom')}</TableHead>
              <TableHead>{t('itemsTable.colBaseUnitPrice')}</TableHead>
              <TableHead>{t('itemsTable.colVolumeTiers')}</TableHead>
              <TableHead className="text-end">{t('itemsTable.colActions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                  {t('itemsTable.loading')}
                </TableCell>
              </TableRow>
            ) : filteredItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-xs text-muted-foreground">
                  {t('itemsTable.empty')}
                </TableCell>
              </TableRow>
            ) : (
              filteredItems.map((item) => {
                const tierCount = item.quantityTiers?.length ?? 0
                const isVariantOverride = Boolean(item.productVariantId)

                return (
                  <TableRow key={item.id} className="hover:bg-muted/40">
                    <TableCell>
                      <div className="font-semibold text-xs text-foreground">
                        {item.productName || t('itemsTable.productFallback', { id: item.productId })}
                      </div>
                      {isVariantOverride && (
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <Badge variant="outline" className="text-[10px] text-primary border-primary/30">
                            {t('itemsTable.variantPrefix', {
                              label: item.variantName || item.variantCode || `#${item.productVariantId}`,
                            })}
                          </Badge>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {item.sku || '—'}
                    </TableCell>
                    <TableCell className="text-xs">
                      {item.unitOfMeasureCode || item.unitOfMeasureName || `#${item.unitOfMeasureId}`}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-xs text-foreground">
                          ${item.unitPrice}
                        </span>
                        {conflictMap.has(item.id) && (
                          <Badge
                            variant="destructive"
                            className="text-[10px] px-1.5 py-0 gap-1"
                            title={t('itemsTable.minPriceTooltip', {
                              price: conflictMap.get(item.id)!.minSellingPrice,
                            })}
                          >
                            <AlertCircle className="h-2.5 w-2.5" />
                            {t('itemsTable.belowMinBadge', {
                              price: conflictMap.get(item.id)!.minSellingPrice,
                            })}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <PermissionGate
                        permission="products.price_list.tiers.manage"
                        fallback={
                          <span className="text-xs text-muted-foreground">
                            {t(tierCount === 1 ? 'itemsTable.tierOne' : 'itemsTable.tierOther', {
                              count: tierCount,
                            })}
                          </span>
                        }
                      >
                        {tierCount > 0 ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-6 text-[11px] gap-1 px-2 border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            onClick={() => setActiveTierModalItem(item)}
                          >
                            <Layers className="h-3 w-3" />
                            {t(tierCount === 1 ? 'itemsTable.tierOne' : 'itemsTable.tierOther', {
                              count: tierCount,
                            })}
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 text-[11px] text-muted-foreground hover:text-foreground px-2"
                            onClick={() => setActiveTierModalItem(item)}
                            disabled={isImmutable}
                          >
                            {t('itemsTable.addTiersBtn')}
                          </Button>
                        )}
                      </PermissionGate>
                    </TableCell>
                    <TableCell className="text-end">
                      {!isImmutable ? (
                        <div className="flex items-center justify-end gap-1">
                          <PermissionGate permission="products.price_list.items.update">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground"
                              onClick={() => {
                                setEditingItem(item)
                                setEditPrice(item.unitPrice)
                                setIsEditOpen(true)
                              }}
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                          </PermissionGate>
                          <PermissionGate permission="products.price_list.items.delete">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive hover:bg-destructive/10"
                              onClick={() => onDeleteItem(item.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </PermissionGate>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground italic flex items-center justify-end gap-1">
                          <Lock className="h-3 w-3" /> {t('itemsTable.locked')}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Add Price Item Dialog */}
      <Dialog
        open={isAddOpen}
        onOpenChange={(open) => {
          setIsAddOpen(open)
          if (!open) resetAddForm()
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <form onSubmit={handleAddSubmit}>
            <DialogHeader>
              <DialogTitle>{t('itemsTable.addDialogTitle')}</DialogTitle>
              <DialogDescription>
                {t('itemsTable.addDialogDesc')}
              </DialogDescription>
            </DialogHeader>

            {formError && (
              <div className="mt-2 p-2.5 bg-destructive/10 text-destructive text-xs rounded-md">
                {formError}
              </div>
            )}

            <div className="grid gap-4 py-4">
              {/* Type Filter Pills */}
              <div className="grid gap-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="catalogItemPicker">{t('itemsTable.productVariantRequired')}</Label>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { key: 'ALL', label: t('itemsTable.filterAll', { count: catalogCounts.all }) },
                        { key: 'PRODUCT', label: t('itemsTable.filterProducts', { count: catalogCounts.product }) },
                        { key: 'VARIANT', label: t('itemsTable.filterVariants', { count: catalogCounts.variant }) },
                      ] as const
                    ).map((tab) => (
                      <Button
                        key={tab.key}
                        type="button"
                        size="sm"
                        variant={catalogFilter === tab.key ? 'default' : 'outline'}
                        onClick={() => setCatalogFilter(tab.key)}
                        className="h-6 px-2 text-[11px]"
                      >
                        {tab.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <VirtualCombobox
                  id="catalogItemPicker"
                  options={catalogOptions}
                  value={selectedCatalogKey}
                  onChange={handleSelectCatalogEntry}
                  isLoading={isLoadingCatalog}
                  modal={true}
                  allowClear={true}
                  placeholder={t('itemsTable.catalogPickerPlaceholder')}
                  searchPlaceholder={t('itemsTable.catalogPickerSearch')}
                  emptyText={t('itemsTable.catalogPickerEmpty')}
                />

                {selectedCatalogEntry && (
                  <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-[11px]">
                    <Package className="h-3.5 w-3.5 text-primary shrink-0" />
                    <Badge variant="outline" className="text-[10px]">
                      {selectedCatalogEntry.kind === 'VARIANT'
                        ? t('itemsTable.variantOverride')
                        : t('itemsTable.baseProductBadge')}
                    </Badge>
                    <span className="font-mono text-foreground">
                      {t('itemsTable.skuDisplay', { sku: selectedCatalogEntry.sku })}
                    </span>
                    <span className="text-muted-foreground">
                      {t('itemsTable.productIdDisplay', { id: selectedCatalogEntry.productId })}
                      {selectedCatalogEntry.productVariantId
                        ? t('itemsTable.variantIdSuffix', { id: selectedCatalogEntry.productVariantId })
                        : ''}
                    </span>
                  </div>
                )}
              </div>

              {/* Searchable Unit of Measure Picker */}
              <div className="grid gap-2">
                <Label htmlFor="unitOfMeasurePicker">{t('itemsTable.uomRequired')}</Label>
                <VirtualCombobox
                  id="unitOfMeasurePicker"
                  options={uomOptions}
                  value={unitOfMeasureId}
                  onChange={(val) => {
                    setUnitOfMeasureId(val)
                    setFormError(null)
                  }}
                  disabled={!selectedCatalogEntry || isLoadingCatalog}
                  isLoading={isLoadingCatalog}
                  modal={true}
                  allowClear={false}
                  placeholder={
                    selectedCatalogEntry
                      ? t('itemsTable.selectUomPlaceholder')
                      : t('itemsTable.selectProductFirst')
                  }
                  searchPlaceholder={t('itemsTable.uomSearchPlaceholder')}
                  emptyText={t('itemsTable.uomEmpty')}
                />
              </div>

              {isExactDuplicate && (
                <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    {t('itemsTable.duplicateWarning')}
                  </span>
                </div>
              )}

              <div className="grid gap-2">
                <Label htmlFor="unitPrice">{t('itemsTable.unitSellingPriceRequired')}</Label>
                <Input
                  id="unitPrice"
                  type="number"
                  step="0.0001"
                  min="0"
                  placeholder={t('itemsTable.unitPricePlaceholder')}
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={
                  isSubmitting ||
                  !productId ||
                  !unitOfMeasureId ||
                  !unitPrice ||
                  isExactDuplicate
                }
              >
                {isSubmitting ? t('itemsTable.adding') : t('itemsTable.addSubmitBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Price Item Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <form onSubmit={handleEditSubmit}>
            <DialogHeader>
              <DialogTitle>{t('itemsTable.editDialogTitle')}</DialogTitle>
              <DialogDescription>
                {editingItem?.productName} ({editingItem?.unitOfMeasureCode})
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="editPrice">{t('itemsTable.unitSellingPriceLabel')}</Label>
                <Input
                  id="editPrice"
                  type="number"
                  step="0.0001"
                  min="0"
                  value={editPrice}
                  onChange={(e) => setEditPrice(e.target.value)}
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsEditOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? t('common.saving') : t('itemsTable.savePriceBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Quantity Tiers Modal */}
      <QuantityTiersModal
        item={activeTierModalItem}
        isOpen={Boolean(activeTierModalItem)}
        onClose={() => setActiveTierModalItem(null)}
        onSave={async (tiers) => {
          if (activeTierModalItem) {
            await onSaveTiers(activeTierModalItem.id, tiers)
          }
        }}
      />

      {/* Bulk Import Modal */}
      <BulkImportDialog
        versionId={version.id}
        versionStatus={version.status}
        open={isImportOpen}
        onOpenChange={setIsImportOpen}
        onImportComplete={() => {
          setIsImportOpen(false)
          window.location.reload()
        }}
      />

      {/* Cost-Based Price Advisor Modal */}
      <CostPriceAdvisorModal
        versionId={version.id}
        versionStatus={version.status}
        open={isAdvisorOpen}
        onOpenChange={setIsAdvisorOpen}
        onApplied={() => {
          setIsAdvisorOpen(false)
          window.location.reload()
        }}
      />
    </div>
  )
}
