import { Loader2, Trash2 } from 'lucide-react'
import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { resolveSimulatorLinePriceServerFn } from '../../api/simulator.api'
import {
  useSimulatorProducts,
  useSimulatorProductVariants,
} from '../../hooks/usePromotionSimulatorData'
import type {
  SimulatorBrandOption,
  SimulatorCategoryOption,
  SimulatorProductOption,
  SimulatorProductVariantOption,
  SimulatorResolvedPrice,
} from '../../services/promotion-simulator-lookup.service'
import { FilterableSingleCombobox, type FilterableSingleOption } from './FilterableMultiCombobox'

export interface SimulatorCartLine {
  lineId: string
  productId: string | null
  productName: string
  productCode: string
  categoryId: string | null
  categoryName: string | null
  brandId: string | null
  brandName: string | null
  baseUomId: string | null
  hasVariants: boolean
  variantId: string | null
  variantName: string | null
  variantSku: string | null
  inventoryItemId: string | null
  inventoryCode: string | null
  quantity: string
  unitPrice: string
  priceSource: 'PRICE_LIST' | 'MANUAL' | 'NONE'
  priceListName: string | null
  isResolvingPrice: boolean
}

export function createEmptySimulatorCartLine(index: number): SimulatorCartLine {
  return {
    lineId: `sim_${Date.now()}_${index}`,
    productId: null,
    productName: '',
    productCode: '',
    categoryId: null,
    categoryName: null,
    brandId: null,
    brandName: null,
    baseUomId: null,
    hasVariants: false,
    variantId: null,
    variantName: null,
    variantSku: null,
    inventoryItemId: null,
    inventoryCode: null,
    quantity: '1',
    unitPrice: '',
    priceSource: 'NONE',
    priceListName: null,
    isResolvingPrice: false,
  }
}

interface SimulatorCartLineRowProps {
  line: SimulatorCartLine
  index: number
  canRemove: boolean
  categories: SimulatorCategoryOption[]
  brands: SimulatorBrandOption[]
  branchId: string
  channel: string
  customerGroupId: string
  evaluatedAt: string
  onUpdate: (lineId: string, updater: (prev: SimulatorCartLine) => SimulatorCartLine) => void
  onRemove: (lineId: string) => void
}

export function SimulatorCartLineRow({
  line,
  index,
  canRemove,
  categories,
  brands,
  branchId,
  channel,
  customerGroupId,
  evaluatedAt,
  onUpdate,
  onRemove,
}: SimulatorCartLineRowProps) {
  const { t, i18n } = useTranslation('promotions')
  const isArabic = i18n.language?.startsWith('ar')

  const [productSearch, setProductSearch] = React.useState('')
  const [debouncedSearch, setDebouncedSearch] = React.useState('')
  const [categoryFilter, setCategoryFilter] = React.useState('')
  const [brandFilter, setBrandFilter] = React.useState('')
  const [onlyActiveVariants, setOnlyActiveVariants] = React.useState(true)

  const priceReqSeqRef = React.useRef(0)

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(productSearch), 250)
    return () => clearTimeout(timer)
  }, [productSearch])

  const { data: products = [], isFetching: productsLoading } = useSimulatorProducts({
    search: debouncedSearch,
    categoryId: categoryFilter,
    brandId: brandFilter,
    status: 'ALL',
  })

  const { data: variants = [], isFetching: variantsLoading } = useSimulatorProductVariants(
    line.productId,
    onlyActiveVariants,
  )

  const productById = React.useMemo(() => {
    const map = new Map<string, SimulatorProductOption>()
    for (const p of products) map.set(p.id, p)
    return map
  }, [products])

  const variantById = React.useMemo(() => {
    const map = new Map<string, SimulatorProductVariantOption>()
    for (const v of variants) map.set(v.id, v)
    return map
  }, [variants])

  const resolvePriceForSelection = React.useCallback(
    async (productId: string, variantId: string | null, unitOfMeasureId: string, qty: string) => {
      const seq = ++priceReqSeqRef.current
      onUpdate(line.lineId, (prev) => ({ ...prev, isResolvingPrice: true }))
      try {
        const res = (await resolveSimulatorLinePriceServerFn({
          data: {
            productId,
            variantId,
            unitOfMeasureId,
            branchId: branchId || null,
            channel,
            customerGroupId: customerGroupId || null,
            quantity: qty || '1',
            evaluatedAt: evaluatedAt ? new Date(evaluatedAt).toISOString() : undefined,
          },
        })) as SimulatorResolvedPrice

        if (seq !== priceReqSeqRef.current) return

        onUpdate(line.lineId, (prev) => ({
          ...prev,
          isResolvingPrice: false,
          unitPrice: res.unitPrice !== null ? res.unitPrice : prev.unitPrice || '0.00',
          priceSource: res.unitPrice !== null ? 'PRICE_LIST' : 'MANUAL',
          priceListName: res.priceListName,
        }))
      } catch {
        if (seq !== priceReqSeqRef.current) return
        onUpdate(line.lineId, (prev) => ({
          ...prev,
          isResolvingPrice: false,
          priceSource: prev.unitPrice ? 'MANUAL' : 'NONE',
        }))
      }
    },
    [branchId, channel, customerGroupId, evaluatedAt, line.lineId, onUpdate],
  )

  // Auto-select the single active variant when a product has exactly 1 variant
  React.useEffect(() => {
    if (!line.productId || line.variantId || variantsLoading || variants.length !== 1) return
    const soleVariant = variants[0]
    const vName = (isArabic && soleVariant.variantNameAr) || soleVariant.variantName
    onUpdate(line.lineId, (prev) => {
      if (prev.productId !== line.productId || prev.variantId) return prev
      return {
        ...prev,
        variantId: soleVariant.id,
        variantName: vName,
        variantSku: soleVariant.sku,
        inventoryItemId: soleVariant.inventoryItemId,
        inventoryCode: soleVariant.inventoryCode,
      }
    })
    const uomId = soleVariant.baseUomId || line.baseUomId
    if (uomId) {
      void resolvePriceForSelection(line.productId, soleVariant.id, uomId, line.quantity)
    }
  }, [
    isArabic,
    line.baseUomId,
    line.lineId,
    line.productId,
    line.quantity,
    line.variantId,
    onUpdate,
    resolvePriceForSelection,
    variants,
    variantsLoading,
  ])

  const productOptions: FilterableSingleOption[] = React.useMemo(() => {
    const opts: FilterableSingleOption[] = products.map((p) => {
      const displayName = (isArabic && p.nameAr) || p.name
      const catName = (isArabic && p.categoryNameAr) || p.categoryName
      const brName = (isArabic && p.brandNameAr) || p.brandName
      return {
        value: p.id,
        label: displayName,
        subLabel: [p.productCode, p.primarySku, catName, brName].filter(Boolean).join(' • '),
        badge:
          p.variantCount > 0
            ? t('simulator.variantCountBadge', { count: p.variantCount })
            : p.status,
        keywords: [p.productCode, p.primarySku, p.name, p.nameAr ?? '', catName, brName ?? ''],
      }
    })

    // Ensure currently selected product remains visible in trigger even if search/filters hide it
    if (line.productId && !productById.has(line.productId)) {
      opts.unshift({
        value: line.productId,
        label: line.productName,
        subLabel: [line.productCode, line.categoryName, line.brandName].filter(Boolean).join(' • '),
      })
    }
    return opts
  }, [isArabic, line, productById, products, t])

  const variantOptions: FilterableSingleOption[] = React.useMemo(() => {
    const opts: FilterableSingleOption[] = variants.map((v) => {
      const displayName = (isArabic && v.variantNameAr) || v.variantName
      const attrSummary = v.attributes
        .map((a) => {
          const aName = (isArabic && a.attributeNameAr) || a.attributeName
          const aVal = (isArabic && a.valueAr) || a.value
          return `${aName}: ${aVal}`
        })
        .join(' • ')
      return {
        value: v.id,
        label: displayName,
        subLabel: [v.sku, v.variantCode, attrSummary, v.inventoryCode].filter(Boolean).join(' • '),
        badge: v.isActive ? v.sku : t('simulator.inactiveBadge'),
        keywords: [v.variantCode, v.sku, v.variantName, v.variantNameAr ?? '', attrSummary],
      }
    })

    if (line.variantId && !variantById.has(line.variantId)) {
      opts.unshift({
        value: line.variantId,
        label: line.variantName || line.variantSku || line.variantId,
        subLabel: line.variantSku ?? undefined,
      })
    }
    return opts
  }, [isArabic, line.variantId, line.variantName, line.variantSku, t, variantById, variants])

  const handleProductChange = (nextProductId: string) => {
    if (!nextProductId) {
      priceReqSeqRef.current++
      onUpdate(line.lineId, (prev) => ({
        ...prev,
        productId: null,
        productName: '',
        productCode: '',
        categoryId: null,
        categoryName: null,
        brandId: null,
        brandName: null,
        baseUomId: null,
        hasVariants: false,
        variantId: null,
        variantName: null,
        variantSku: null,
        inventoryItemId: null,
        inventoryCode: null,
        unitPrice: '',
        priceSource: 'NONE',
        priceListName: null,
        isResolvingPrice: false,
      }))
      return
    }

    const chosen = productById.get(nextProductId)
    if (!chosen) return
    const pName = (isArabic && chosen.nameAr) || chosen.name
    const cName = (isArabic && chosen.categoryNameAr) || chosen.categoryName
    const bName = (isArabic && chosen.brandNameAr) || chosen.brandName

    onUpdate(line.lineId, (prev) => ({
      ...prev,
      productId: chosen.id,
      productName: pName,
      productCode: chosen.productCode,
      categoryId: chosen.categoryId,
      categoryName: cName,
      brandId: chosen.brandId,
      brandName: bName,
      baseUomId: chosen.baseUomId,
      hasVariants: chosen.hasVariants || chosen.variantCount > 0,
      variantId: null,
      variantName: null,
      variantSku: null,
      inventoryItemId: null,
      inventoryCode: null,
    }))

    // Resolve base product price immediately if it has no variants (or as initial fallback)
    if (!chosen.hasVariants && chosen.variantCount === 0 && chosen.baseUomId) {
      void resolvePriceForSelection(chosen.id, null, chosen.baseUomId, line.quantity)
    }
  }

  const handleVariantChange = (nextVariantId: string) => {
    if (!nextVariantId) {
      onUpdate(line.lineId, (prev) => ({
        ...prev,
        variantId: null,
        variantName: null,
        variantSku: null,
        inventoryItemId: null,
        inventoryCode: null,
      }))
      if (line.productId && line.baseUomId) {
        void resolvePriceForSelection(line.productId, null, line.baseUomId, line.quantity)
      }
      return
    }

    const chosen = variantById.get(nextVariantId)
    if (!chosen || !line.productId) return
    const vName = (isArabic && chosen.variantNameAr) || chosen.variantName

    onUpdate(line.lineId, (prev) => ({
      ...prev,
      variantId: chosen.id,
      variantName: vName,
      variantSku: chosen.sku,
      inventoryItemId: chosen.inventoryItemId,
      inventoryCode: chosen.inventoryCode,
    }))

    const uomId = chosen.baseUomId || line.baseUomId
    if (uomId) {
      void resolvePriceForSelection(line.productId, chosen.id, uomId, line.quantity)
    }
  }

  const numericQty = Number(line.quantity)
  const numericPrice = Number(line.unitPrice)
  const lineSubtotal =
    Number.isFinite(numericQty) && Number.isFinite(numericPrice)
      ? Math.max(0, numericQty * numericPrice)
      : 0

  return (
    <div className="rounded-lg border bg-muted/15 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-muted-foreground">#{index + 1}</span>
          {line.productId && (
            <div className="flex flex-wrap items-center gap-1">
              {line.categoryName && (
                <Badge variant="outline" className="text-[10px] py-0 h-4 font-normal">
                  {line.categoryName}
                </Badge>
              )}
              {line.brandName && (
                <Badge variant="outline" className="text-[10px] py-0 h-4 font-normal">
                  {line.brandName}
                </Badge>
              )}
              {line.inventoryCode && (
                <Badge variant="secondary" className="text-[10px] py-0 h-4 font-mono">
                  {line.inventoryCode}
                </Badge>
              )}
            </div>
          )}
        </div>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 w-7 p-0 text-destructive hover:text-destructive shrink-0"
          onClick={() => onRemove(line.lineId)}
          disabled={!canRemove}
          title={t('simulator.removeLineBtn')}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      </div>

      {/* Linked Product -> Variant Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label
            htmlFor={`line-product-${line.lineId}`}
            className="text-[11px] font-medium text-muted-foreground block mb-1"
          >
            {t('simulator.productLabel')}
          </label>
          <FilterableSingleCombobox
            id={`line-product-${line.lineId}`}
            options={productOptions}
            value={line.productId}
            onChange={handleProductChange}
            placeholder={t('simulator.productPlaceholder')}
            searchPlaceholder={t('simulator.productSearchPlaceholder')}
            emptyText={t('simulator.noProductsFound')}
            clearLabel={t('simulator.clearSelection')}
            isLoading={productsLoading}
            searchValue={productSearch}
            onSearchChange={setProductSearch}
            filters={[
              {
                key: 'category',
                label: t('simulator.filterByCategory'),
                value: categoryFilter,
                onChange: setCategoryFilter,
                options: [
                  { value: '', label: t('simulator.allCategories') },
                  ...categories.map((c) => ({
                    value: c.id,
                    label: (isArabic && c.nameAr) || c.name,
                  })),
                ],
              },
              {
                key: 'brand',
                label: t('simulator.filterByBrand'),
                value: brandFilter,
                onChange: setBrandFilter,
                options: [
                  { value: '', label: t('simulator.allBrands') },
                  ...brands.map((b) => ({
                    value: b.id,
                    label: (isArabic && b.nameAr) || b.name,
                  })),
                ],
              },
            ]}
            hasActiveFilters={Boolean(categoryFilter || brandFilter)}
            clearFiltersLabel={t('simulator.clearFilters')}
            onClearFilters={() => {
              setCategoryFilter('')
              setBrandFilter('')
            }}
          />
        </div>

        <div>
          <label
            htmlFor={`line-variant-${line.lineId}`}
            className="text-[11px] font-medium text-muted-foreground block mb-1"
          >
            {t('simulator.variantLabel')}
          </label>
          <FilterableSingleCombobox
            id={`line-variant-${line.lineId}`}
            options={variantOptions}
            value={line.variantId}
            onChange={handleVariantChange}
            disabled={!line.productId}
            placeholder={
              !line.productId
                ? t('simulator.selectProductFirst')
                : variants.length === 0 && !variantsLoading
                  ? t('simulator.noVariantsAvailable')
                  : t('simulator.variantPlaceholder')
            }
            searchPlaceholder={t('simulator.variantSearchPlaceholder')}
            emptyText={t('simulator.noVariantsAvailable')}
            clearLabel={t('simulator.clearSelection')}
            isLoading={variantsLoading}
            toggleFilter={{
              label: t('simulator.activeVariantsOnly'),
              checked: onlyActiveVariants,
              onChange: setOnlyActiveVariants,
            }}
            hasActiveFilters={!onlyActiveVariants}
            clearFiltersLabel={t('simulator.clearFilters')}
            onClearFilters={() => setOnlyActiveVariants(true)}
          />
        </div>
      </div>

      {/* Quantity, Editable Unit Price (with Auto Price source badge), and Line Subtotal */}
      <div className="grid grid-cols-12 gap-2 items-end">
        <div className="col-span-4">
          <label
            htmlFor={`line-qty-${line.lineId}`}
            className="text-[11px] font-medium text-muted-foreground block mb-1"
          >
            {t('simulator.qtyPlaceholder')}
          </label>
          <Input
            id={`line-qty-${line.lineId}`}
            className="h-8 text-xs font-mono"
            type="number"
            min="0.0001"
            step="any"
            placeholder={t('simulator.qtyPlaceholder')}
            value={line.quantity}
            onChange={(e) =>
              onUpdate(line.lineId, (prev) => ({ ...prev, quantity: e.target.value }))
            }
          />
        </div>

        <div className="col-span-5">
          <div className="flex items-center justify-between mb-1 gap-1">
            <label
              htmlFor={`line-price-${line.lineId}`}
              className="text-[11px] font-medium text-muted-foreground"
            >
              {t('simulator.unitPricePlaceholder')}
            </label>
            {line.isResolvingPrice ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
                {t('simulator.resolvingPrice')}
              </span>
            ) : line.priceSource === 'PRICE_LIST' ? (
              <span
                className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium truncate max-w-[110px]"
                title={line.priceListName ?? undefined}
              >
                {line.priceListName || t('simulator.priceSourcePriceList')}
              </span>
            ) : line.priceSource === 'MANUAL' ? (
              <span className="text-[10px] text-muted-foreground">
                {t('simulator.priceSourceManual')}
              </span>
            ) : null}
          </div>
          <Input
            id={`line-price-${line.lineId}`}
            className="h-8 text-xs font-mono"
            type="number"
            min="0"
            step="0.01"
            placeholder={t('simulator.unitPricePlaceholder')}
            value={line.unitPrice}
            onChange={(e) =>
              onUpdate(line.lineId, (prev) => ({
                ...prev,
                unitPrice: e.target.value,
                priceSource: 'MANUAL',
                priceListName: null,
              }))
            }
          />
        </div>

        <div className="col-span-3 text-end">
          <div className="text-[10px] text-muted-foreground mb-1">
            {t('simulator.lineSubtotalLabel')}
          </div>
          <div className="h-8 flex items-center justify-end font-mono text-xs font-semibold px-2 rounded-md bg-background border">
            ${lineSubtotal.toFixed(2)}
          </div>
        </div>
      </div>
    </div>
  )
}
