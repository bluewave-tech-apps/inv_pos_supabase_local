/**
 * Searchable Warehouse Combobox Component
 * Feature: 007-stock-balance-engine
 * 
 * Provides:
 * - Searchable dropdown for warehouses
 * - Filtering across warehouse name and warehouse code
 * - Option clear button and instant search input reset
 * - Mono badge for warehouse code
 * - Resilient data fetching via TanStack Query with prop override support
 */

import React, { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Check, ChevronsUpDown, Search, X, Warehouse as WarehouseIcon, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { listWarehousesForStockServerFn } from '../../api/stock-transactions.server'

export interface WarehouseOptionDTO {
  id: string
  name: string
  warehouseCode: string
  branchId?: string
  branchName?: string
  statusCode?: string
}

export interface WarehouseComboboxProps {
  value?: string
  onChange: (value: string, warehouse?: WarehouseOptionDTO) => void
  warehouses?: WarehouseOptionDTO[]
  placeholder?: string
  searchPlaceholder?: string
  disabled?: boolean
  error?: boolean
  allowClear?: boolean
  clearLabel?: string
  className?: string
  triggerClassName?: string
  id?: string
}

export function WarehouseCombobox({
  value,
  onChange,
  warehouses: propWarehouses,
  placeholder,
  searchPlaceholder,
  disabled = false,
  error = false,
  allowClear = false,
  clearLabel,
  className,
  triggerClassName,
  id,
}: WarehouseComboboxProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const resolvedPlaceholder = placeholder ?? t('stockBalance.comboboxes.selectWarehouse', 'Select Warehouse...')
  const resolvedSearchPlaceholder = searchPlaceholder ?? t('stockBalance.comboboxes.searchWarehouse', 'Search warehouse name or code...')
  const resolvedClearLabel = clearLabel ?? t('stockBalance.comboboxes.clearSelection', 'None (Clear selection)')

  // Self-contained query only when warehouses prop is not supplied
  const { data: fetchedWarehouses = [], isLoading } = useQuery<WarehouseOptionDTO[]>({
    queryKey: ['stock-warehouses-dropdown'],
    queryFn: () => listWarehousesForStockServerFn(),
    staleTime: 1000 * 60 * 5, // 5 minutes cache
    enabled: propWarehouses === undefined,
  })

  const effectiveWarehouses = useMemo(() => {
    if (propWarehouses !== undefined) {
      return propWarehouses
    }
    return fetchedWarehouses
  }, [propWarehouses, fetchedWarehouses])

  // Filter warehouses by search term client-side
  const filteredWarehouses = useMemo(() => {
    if (!searchTerm.trim()) return effectiveWarehouses
    const q = searchTerm.toLowerCase()
    return effectiveWarehouses.filter(
      (wh) =>
        wh.name.toLowerCase().includes(q) ||
        wh.warehouseCode.toLowerCase().includes(q)
    )
  }, [effectiveWarehouses, searchTerm])

  // Current active warehouse
  const selectedWarehouse = useMemo(() => {
    if (!value) return null
    return effectiveWarehouses.find((wh) => wh.id === value) || null
  }, [effectiveWarehouses, value])

  const handleSelect = (whId: string, wh?: WarehouseOptionDTO) => {
    onChange(whId, wh)
    setOpen(false)
  }

  const handleClearSelection = (e: React.MouseEvent) => {
    e.stopPropagation()
    onChange('', undefined)
  }

  const handleClearSearch = (e: React.MouseEvent) => {
    e.stopPropagation()
    setSearchTerm('')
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
              !selectedWarehouse && 'text-muted-foreground',
              triggerClassName
            )}
          >
            <span className="truncate flex-1 pe-1.5 flex items-center gap-1.5">
              <WarehouseIcon className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
              {selectedWarehouse ? (
                <span className="truncate font-medium text-foreground flex items-center gap-1.5">
                  <span className="truncate">{selectedWarehouse.name}</span>
                  <Badge
                    variant="secondary"
                    className="h-4 px-1 text-[10px] font-mono tracking-tight text-muted-foreground bg-muted shrink-0"
                  >
                    {selectedWarehouse.warehouseCode}
                  </Badge>
                </span>
              ) : (
                <span className="text-muted-foreground truncate">{resolvedPlaceholder}</span>
              )}
            </span>

            <div className="flex items-center gap-1 shrink-0 text-muted-foreground">
              {allowClear && selectedWarehouse && !disabled && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={handleClearSelection}
                  className="p-0.5 rounded-sm hover:bg-secondary/80 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                  title={t('stockBalance.comboboxes.clearWarehouse', 'Clear warehouse selection')}
                  aria-label={t('stockBalance.comboboxes.clearWarehouse', 'Clear warehouse selection')}
                >
                  <X className="h-3 w-3" />
                </span>
              )}
              <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" />
            </div>
          </Button>
        </PopoverTrigger>

        <PopoverContent
          className="w-[320px] max-w-[95vw] p-0 shadow-xl border border-border bg-popover rounded-lg overflow-hidden"
          align="start"
        >
          {/* Search Box Header */}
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

          {/* Optional Clear Selection Button */}
          {allowClear && (
            <div className="p-1 border-b border-border bg-muted/50">
              <button
                type="button"
                onClick={() => handleSelect('', undefined)}
                className={cn(
                  'w-full px-2.5 py-1.5 rounded-md text-start text-xs flex items-center justify-between text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors',
                  !value && 'bg-primary/10 text-primary font-medium'
                )}
              >
                <div className="flex items-center gap-2">
                  <Check
                    className={cn(
                      'h-3.5 w-3.5 shrink-0',
                      !value ? 'opacity-100 text-primary font-bold' : 'opacity-0'
                    )}
                  />
                  <span className="italic">{resolvedClearLabel}</span>
                </div>
              </button>
            </div>
          )}

          {/* Warehouse Options List */}
          <div className="max-h-[240px] overflow-y-auto p-1 divide-y divide-border/20">
            {isLoading && effectiveWarehouses.length === 0 ? (
              <div className="flex items-center justify-center p-4 text-xs text-muted-foreground gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                <span>{t('stockBalance.comboboxes.loadingWarehouses', 'Loading warehouses...')}</span>
              </div>
            ) : filteredWarehouses.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">
                {t('stockBalance.comboboxes.noWarehouses', 'No matching warehouses found.')}
              </div>
            ) : (
              filteredWarehouses.map((wh) => {
                const isSelected = wh.id === value
                return (
                  <button
                    key={wh.id}
                    type="button"
                    onClick={() => handleSelect(wh.id, wh)}
                    className={cn(
                      'w-full px-2.5 py-2 text-start text-xs rounded-md transition-all flex items-center justify-between gap-2',
                      isSelected
                        ? 'bg-primary/10 text-primary font-medium'
                        : 'hover:bg-muted/80 text-foreground'
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <Check
                        className={cn(
                          'h-3.5 w-3.5 shrink-0',
                          isSelected ? 'opacity-100 text-primary font-bold' : 'opacity-0'
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs">{wh.name}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {wh.statusCode && wh.statusCode !== 'ACTIVE' && (
                        <Badge
                          variant="outline"
                          className="h-4 px-1 text-[9px] font-mono border-amber-500/40 text-amber-600 dark:text-amber-400"
                        >
                          {t(`stockBalance.warehouseStatuses.${wh.statusCode}`, wh.statusCode)}
                        </Badge>
                      )}
                      <Badge
                        variant="outline"
                        className={cn(
                          'h-4 px-1.5 text-[10px] font-mono shrink-0',
                          isSelected
                            ? 'border-primary/40 text-primary'
                            : 'text-muted-foreground border-border'
                        )}
                      >
                        {wh.warehouseCode}
                      </Badge>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}

