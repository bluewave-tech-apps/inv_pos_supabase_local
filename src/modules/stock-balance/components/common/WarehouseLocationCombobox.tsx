/**
 * Searchable Warehouse Location Combobox
 * Features:
 * - Searchable dropdown for bin / storage locations
 * - Optional selection with quick "No Location (General Bin)" or Clear button
 * - Filtered automatically by the modal's selected Warehouse ID
 * - Cancel / clear search button
 * - Clear display of locationCode, location name, and warehouse context tag
 */

import React, { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Check, ChevronsUpDown, Search, X, MapPin, Building2, Loader2 } from 'lucide-react'
import { formatLocaleNumber } from '@/lib/i18n/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  listWarehouseLocationsServerFn,
} from '../../api/stock-lookups.server'
import type {
  WarehouseLocationLookupDTO,
} from '../../types/stock-lookups.types'

export interface WarehouseLocationComboboxProps {
  value?: string
  onChange: (value: string, location?: WarehouseLocationLookupDTO) => void
  warehouseId?: string
  placeholder?: string
  searchPlaceholder?: string
  disabled?: boolean
  error?: boolean
  className?: string
  id?: string
}

export function WarehouseLocationCombobox({
  value,
  onChange,
  warehouseId,
  placeholder,
  searchPlaceholder,
  disabled = false,
  error = false,
  className,
  id,
}: WarehouseLocationComboboxProps) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const resolvedPlaceholder = placeholder ?? t('stockBalance.comboboxes.selectLocation', 'Optional Bin / Location')
  const resolvedSearchPlaceholder = searchPlaceholder ?? t('stockBalance.comboboxes.searchLocation', 'Search location code or name...')

  // Fetch locations optionally filtered by warehouse
  const { data: locations = [], isLoading } = useQuery<WarehouseLocationLookupDTO[]>({
    queryKey: ['warehouse-locations-lookup', warehouseId],
    queryFn: () =>
      listWarehouseLocationsServerFn({
        data: {
          warehouseId: warehouseId || undefined,
        },
      }),
    staleTime: 1000 * 60 * 5, // 5 minutes cache
  })

  // Filter locations by search term client-side
  const filteredLocations = useMemo(() => {
    if (!searchTerm.trim()) return locations
    const q = searchTerm.toLowerCase()
    return locations.filter(
      (loc) =>
        loc.locationCode.toLowerCase().includes(q) ||
        loc.name.toLowerCase().includes(q) ||
        loc.warehouseName.toLowerCase().includes(q)
    )
  }, [locations, searchTerm])

  // Resolve current selection
  const selectedLocation = useMemo(() => {
    if (!value) return null
    return locations.find((l) => l.id === value) || null
  }, [locations, value])

  const handleSelect = (locId: string, loc?: WarehouseLocationLookupDTO) => {
    onChange(locId, loc)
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
              !selectedLocation && 'text-muted-foreground'
            )}
          >
            <span className="truncate flex-1 pe-1.5 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
              {selectedLocation ? (
                <span className="truncate font-medium text-foreground">
                  <span className="font-mono text-primary me-1">
                    {selectedLocation.locationCode}
                  </span>
                  {selectedLocation.name && selectedLocation.name !== selectedLocation.locationCode && (
                    <span className="text-muted-foreground">({selectedLocation.name})</span>
                  )}
                </span>
              ) : (
                <span className="text-muted-foreground">{resolvedPlaceholder}</span>
              )}
            </span>

            <div className="flex items-center gap-1 shrink-0 text-muted-foreground">
              {selectedLocation && !disabled && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={handleClearSelection}
                  className="p-0.5 rounded-sm hover:bg-secondary/80 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                  title={t('stockBalance.comboboxes.clearLocationSelection', 'Clear location selection')}
                  aria-label={t('stockBalance.comboboxes.clearLocationSelection', 'Clear location selection')}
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

          {/* Optional Clear / No Location Option */}
          <div className="p-1 border-b border-border bg-muted/50">
            <button
              type="button"
              onClick={() => handleSelect('')}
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
                <span className="italic">
                  {t('stockBalance.comboboxes.generalStorageOption', 'None (General Bin / Unassigned)')}
                </span>
              </div>
            </button>
          </div>

          {/* Locations list */}
          <div className="max-h-[220px] overflow-y-auto divide-y divide-border/40 scrollbar-thin">
            {filteredLocations.length === 0 ? (
              <div className="p-5 text-center text-xs text-muted-foreground">
                <MapPin className="w-6 h-6 text-muted-foreground/40 mx-auto mb-1.5" />
                <span>
                  {t('stockBalance.comboboxes.noLocations', 'No locations found for this warehouse.')}
                </span>
              </div>
            ) : (
              filteredLocations.map((loc) => {
                const isSelected = loc.id === value
                return (
                  <div
                    key={loc.id}
                    onClick={() => handleSelect(loc.id, loc)}
                    className={cn(
                      'px-3 py-2 cursor-pointer flex items-center justify-between gap-2 transition-colors text-xs select-none',
                      isSelected
                        ? 'bg-primary/10 text-primary font-medium'
                        : 'hover:bg-accent/60 text-foreground'
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <Check
                        className={cn(
                          'h-3.5 w-3.5 shrink-0',
                          isSelected ? 'opacity-100 text-primary font-bold' : 'opacity-0'
                        )}
                      />
                      <div className="flex flex-col min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-foreground">
                            {loc.locationCode}
                          </span>
                          {loc.name && loc.name !== loc.locationCode && (
                            <span className="text-muted-foreground text-[11px] truncate">
                              - {loc.name}
                            </span>
                          )}
                        </div>
                        {!warehouseId && (
                          <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
                            <Building2 className="w-2.5 h-2.5" />
                            <span className="truncate">{loc.warehouseName}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Footer Bar */}
          <div className="px-3 py-1 border-t border-border bg-muted/40 text-[10px] text-muted-foreground flex items-center justify-between">
            <span>
              {t('stockBalance.comboboxes.locationsCount', {
                count: formatLocaleNumber(filteredLocations.length, i18n.language),
              })}
            </span>
            {warehouseId && (
              <span>{t('stockBalance.comboboxes.filteredByWarehouse', 'Filtered by warehouse')}</span>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}

