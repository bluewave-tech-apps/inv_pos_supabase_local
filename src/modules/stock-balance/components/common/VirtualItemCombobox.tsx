/**
 * Virtualized Searchable Product Item Combobox
 * Features:
 * - @tanstack/react-virtual for smooth 60fps scrolling over large inventory catalogs
 * - Search input with instant clear / cancel ("X") button
 * - Horizontal category filter chips for fast 1-click filtering
 * - Rich product metadata: SKU badge, Category tag, Product name, Inventory code, Stock UOM
 * - Hybrid data fetching with TanStack Query (local fast cache + debounced server query)
 */

import React, { useState, useRef, useMemo, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useVirtualizer } from '@tanstack/react-virtual'
import { useTranslation } from 'react-i18next'
import {
  Check,
  ChevronsUpDown,
  Search,
  X,
  Package,
  Layers,
  Tag,
  Loader2,
} from 'lucide-react'
import { formatLocaleNumber } from '@/lib/i18n/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  searchInventoryItemsLookupServerFn,
  listCategoriesForStockServerFn,
} from '../../api/stock-lookups.server'
import type {
  InventoryItemLookupDTO,
  StockCategoryLookupDTO,
} from '../../types/stock-lookups.types'

export interface VirtualItemComboboxProps {
  value?: string
  onChange: (value: string, item?: InventoryItemLookupDTO) => void
  placeholder?: string
  searchPlaceholder?: string
  disabled?: boolean
  error?: boolean
  className?: string
  id?: string
}

export function VirtualItemCombobox({
  value,
  onChange,
  placeholder,
  searchPlaceholder,
  disabled = false,
  error = false,
  className,
  id,
}: VirtualItemComboboxProps) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('ALL')
  const [lastSelectedItem, setLastSelectedItem] = useState<InventoryItemLookupDTO | null>(null)
  const resolvedPlaceholder = placeholder ?? t('stockBalance.comboboxes.selectItem', 'Select Inventory Item...')
  const resolvedSearchPlaceholder = searchPlaceholder ?? t('stockBalance.comboboxes.searchItem', 'Search SKU, name, barcode or code...')

  // Search input debouncing (200ms) for server fallback
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm)
    }, 200)
    return () => clearTimeout(timer)
  }, [searchTerm])

  // Fetch product categories for the horizontal pills
  const { data: categories = [] } = useQuery<StockCategoryLookupDTO[]>({
    queryKey: ['stock-lookup-categories'],
    queryFn: () => listCategoriesForStockServerFn(),
    staleTime: 1000 * 60 * 10, // 10 minutes cache
  })

  // Hybrid query: prefetch common/initial items and query by search/category
  const { data: items = [], isLoading } = useQuery<InventoryItemLookupDTO[]>({
    queryKey: ['stock-lookup-items', debouncedSearch, selectedCategoryId],
    queryFn: () =>
      searchInventoryItemsLookupServerFn({
        data: {
          search: debouncedSearch || undefined,
          categoryId: selectedCategoryId === 'ALL' ? undefined : selectedCategoryId,
          limit: 150,
        },
      }),
    staleTime: 1000 * 60 * 3, // 3 minutes cache
  })

  // Currently selected item resolution (retain cached label if filters hide the selected item)
  const selectedItem = useMemo(() => {
    if (!value) return null
    const fromItems = items.find((i) => i.id === value)
    if (fromItems) return fromItems
    return lastSelectedItem?.id === value ? lastSelectedItem : null
  }, [items, value, lastSelectedItem])

  useEffect(() => {
    if (!value) {
      setLastSelectedItem(null)
    } else {
      const found = items.find((i) => i.id === value)
      if (found) setLastSelectedItem(found)
    }
  }, [value, items])

  // Virtualized scroll container ref
  const parentRef = useRef<HTMLDivElement>(null)

  // Virtualizer instance
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 62,
    overscan: 6,
  })

  const handleSelect = (item: InventoryItemLookupDTO) => {
    setLastSelectedItem(item)
    onChange(item.id, item)
    setOpen(false)
  }

  const handleClearSelection = (e: React.MouseEvent) => {
    e.stopPropagation()
    setLastSelectedItem(null)
    onChange('', undefined)
  }

  const handleClearSearch = (e: React.MouseEvent) => {
    e.stopPropagation()
    setSearchTerm('')
    setDebouncedSearch('')
  }

  return (
    <div className={cn('relative w-full', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className={cn(
              'w-full justify-between font-normal text-start h-8 px-2.5 text-xs bg-background border transition-colors',
              error
                ? 'border-destructive ring-1 ring-destructive focus:ring-destructive'
                : 'border-input hover:border-slate-400 dark:hover:border-border-strong',
              !selectedItem && 'text-muted-foreground'
            )}
          >
            <span className="truncate flex-1 pe-1.5 flex items-center gap-1.5">
              {selectedItem ? (
                <>
                  <span className="shrink-0 px-1 py-0.5 font-mono text-[10px] font-semibold bg-primary/10 text-primary dark:bg-primary/20 rounded">
                    {selectedItem.sku}
                  </span>
                  <span className="truncate font-medium text-foreground">
                    {selectedItem.productName}
                  </span>
                  {selectedItem.variantName && selectedItem.variantName !== 'Standard' && (
                    <span className="text-muted-foreground text-[11px] truncate">
                      ({selectedItem.variantName})
                    </span>
                  )}
                </>
              ) : (
                <span className="flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-muted-foreground" />
                  {resolvedPlaceholder}
                </span>
              )}
            </span>

            <div className="flex items-center gap-1 shrink-0 text-muted-foreground">
              {selectedItem && !disabled && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={handleClearSelection}
                  className="p-0.5 rounded-sm hover:bg-secondary/80 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                  title={t('stockBalance.comboboxes.clearItemSelection', 'Clear item selection')}
                  aria-label={t('stockBalance.comboboxes.clearItemSelection', 'Clear item selection')}
                >
                  <X className="h-3 w-3" />
                </span>
              )}
              <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" />
            </div>
          </Button>
        </PopoverTrigger>

        <PopoverContent
          className="w-[420px] max-w-[95vw] p-0 shadow-xl border border-border bg-popover rounded-lg overflow-hidden"
          align="start"
        >
          {/* Search Box Header with Clear/Cancel button */}
          <div className="flex items-center px-3 py-2 border-b border-border bg-muted/20">
            <Search className="w-4 h-4 text-muted-foreground shrink-0 me-2" />
            <input
              type="text"
              className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
              placeholder={resolvedSearchPlaceholder}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              autoFocus
            />
            {searchTerm ? (
              <button
                type="button"
                onClick={handleClearSearch}
                className="p-1 rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                title={t('stockBalance.comboboxes.clearSearch', 'Clear search')}
                aria-label={t('stockBalance.comboboxes.clearSearch', 'Clear search')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : isLoading ? (
              <Loader2 className="w-3.5 h-3.5 text-muted-foreground animate-spin" />
            ) : null}
          </div>

          {/* Horizontal Category Filter Pills (Chips) for 1-click speed */}
          <div className="flex items-center gap-1 px-2.5 py-1.5 border-b border-border bg-muted/70 overflow-x-auto text-[11px] no-scrollbar">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider shrink-0 me-1 flex items-center gap-1">
              <Layers className="w-3 h-3" />
              {t('stockBalance.comboboxes.catLabel', 'Cat:')}
            </span>
            <button
              type="button"
              onClick={() => setSelectedCategoryId('ALL')}
              className={cn(
                'px-2 py-0.5 rounded-full font-medium transition-all shrink-0',
                selectedCategoryId === 'ALL'
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'bg-muted/80 text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              {t('stockBalance.comboboxes.allChip', 'All')}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={cn(
                  'px-2 py-0.5 rounded-full font-medium transition-all shrink-0 truncate max-w-[120px]',
                  selectedCategoryId === cat.id
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'bg-muted/80 text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
                title={cat.name}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Virtualized Products List */}
          <div
            ref={parentRef}
            className="h-[280px] overflow-y-auto divide-y divide-border/50 relative scrollbar-thin"
          >
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground flex flex-col items-center justify-center h-full">
                <Package className="w-8 h-8 text-muted-foreground/40 mb-2 stroke-[1.5]" />
                <span className="font-medium text-foreground">
                  {isLoading
                    ? t('stockBalance.comboboxes.loadingItems', 'Loading inventory items...')
                    : t('stockBalance.comboboxes.noItems', 'No matching inventory items')}
                </span>
                {!isLoading && (
                  <span className="text-[11px] mt-0.5">
                    {t('stockBalance.comboboxes.noItemsHint', 'Try adjusting your search or category filter.')}
                  </span>
                )}
              </div>
            ) : (
              <div
                style={{
                  height: `${virtualizer.getTotalSize()}px`,
                  width: '100%',
                  position: 'relative',
                }}
              >
                {virtualizer.getVirtualItems().map((virtualRow) => {
                  const item = items[virtualRow.index]
                  if (!item) return null
                  const isSelected = item.id === value

                  return (
                    <div
                      key={item.id}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                      onClick={() => handleSelect(item)}
                      className={cn(
                        'px-3 py-2 cursor-pointer flex items-center justify-between gap-2.5 transition-colors text-xs select-none',
                        isSelected
                          ? 'bg-primary/10 text-primary font-medium'
                          : 'hover:bg-accent/60 text-foreground'
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <Check
                          className={cn(
                            'h-4 w-4 shrink-0',
                            isSelected ? 'opacity-100 text-primary font-bold' : 'opacity-0'
                          )}
                        />
                        <div className="flex flex-col min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-foreground truncate">
                              {item.productName}
                            </span>
                            {item.variantName && item.variantName !== 'Standard' && (
                              <span className="text-[11px] text-muted-foreground truncate">
                                • {item.variantName}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[10px] text-muted-foreground">
                            <span className="font-mono bg-muted px-1 rounded text-foreground font-medium">
                              {t('stockBalance.comboboxes.skuLabel', { sku: item.sku })}
                            </span>
                            <span>•</span>
                            <span className="truncate flex items-center gap-0.5">
                              <Tag className="w-2.5 h-2.5" />
                              {item.categoryName}
                            </span>
                            <span>•</span>
                            <span>{t('stockBalance.comboboxes.uomLabel', { uom: item.stockUomCode })}</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-end shrink-0">
                        <span className="text-[10px] font-mono text-muted-foreground block">
                          {item.inventoryCode}
                        </span>
                        {item.isBatchTracked && (
                          <Badge variant="outline" className="text-[9px] px-1 py-0 h-4 border-amber-500/40 text-amber-600 dark:text-amber-400">
                            {t('stockBalance.comboboxes.batchBadge', 'Batch')}
                          </Badge>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Footer Status Bar */}
          <div className="px-3 py-1.5 border-t border-border bg-muted/40 text-[10px] text-muted-foreground flex items-center justify-between">
            <span>
              {t('stockBalance.comboboxes.itemsAvailableCount', {
                count: formatLocaleNumber(items.length, i18n.language),
              })}
            </span>
            <span>{t('stockBalance.comboboxes.virtualScrollActive', 'Virtual scroll active')}</span>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}

