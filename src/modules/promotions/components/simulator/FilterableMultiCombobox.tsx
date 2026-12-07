import { Check, ChevronsUpDown, Loader2, Plus, Search, X } from 'lucide-react'
import * as React from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export interface FilterableComboboxFilter {
  key: string
  label: string
  value: string
  onChange: (val: string) => void
  options: Array<{ value: string; label: string }>
}

export interface FilterableSingleOption {
  value: string
  label: string
  subLabel?: string
  badge?: string
  badgeClassName?: string
  keywords?: string[]
  disabled?: boolean
}

export interface FilterableSingleComboboxProps {
  options: FilterableSingleOption[]
  value: string | null
  onChange: (value: string) => void
  placeholder: string
  searchPlaceholder: string
  emptyText: string
  clearLabel: string
  clearSelectionTitle?: string
  disabled?: boolean
  isLoading?: boolean
  allowClear?: boolean
  searchValue?: string
  onSearchChange?: (val: string) => void
  filters?: FilterableComboboxFilter[]
  toggleFilter?: {
    label: string
    checked: boolean
    onChange: (checked: boolean) => void
  }
  onClearFilters?: () => void
  clearFiltersLabel?: string
  hasActiveFilters?: boolean
  className?: string
  triggerClassName?: string
  id?: string
}

export function FilterableSingleCombobox({
  options,
  value,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyText,
  clearLabel,
  clearSelectionTitle = 'Clear selection',
  disabled = false,
  isLoading = false,
  allowClear = true,
  searchValue,
  onSearchChange,
  filters,
  toggleFilter,
  onClearFilters,
  clearFiltersLabel = 'Clear filters',
  hasActiveFilters = false,
  className,
  triggerClassName,
  id,
}: FilterableSingleComboboxProps) {
  const [open, setOpen] = React.useState(false)
  const [internalSearch, setInternalSearch] = React.useState('')
  const searchInputRef = React.useRef<HTMLInputElement>(null)

  const effectiveSearch = searchValue !== undefined ? searchValue : internalSearch
  const setSearch = (val: string) => {
    if (onSearchChange) {
      onSearchChange(val)
    } else {
      setInternalSearch(val)
    }
  }

  const selectedOption = React.useMemo(() => {
    if (!value) return null
    return options.find((opt) => opt.value === value) || null
  }, [options, value])

  // If options are server-searched via onSearchChange, still apply lightweight client filtering
  // when user types quickly between fetches, or if client-only, filter directly.
  const filteredOptions = React.useMemo(() => {
    const query = effectiveSearch.trim().toLowerCase()
    if (!query || onSearchChange) return options
    return options.filter((opt) => {
      if (opt.label.toLowerCase().includes(query)) return true
      if (opt.subLabel?.toLowerCase().includes(query)) return true
      if (opt.badge?.toLowerCase().includes(query)) return true
      if (opt.keywords?.some((k) => k.toLowerCase().includes(query))) return true
      return false
    })
  }, [options, effectiveSearch, onSearchChange])

  React.useEffect(() => {
    if (open) {
      const id = setTimeout(() => searchInputRef.current?.focus(), 0)
      return () => clearTimeout(id)
    }
    if (searchValue === undefined) {
      setInternalSearch('')
    }
  }, [open, searchValue])

  const handleSelect = (val: string) => {
    onChange(val)
    setOpen(false)
  }

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation()
    onChange('')
  }

  return (
    <div className={cn('relative w-full', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <div className="relative flex items-center">
          <PopoverTrigger asChild>
            <Button
              id={id}
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={open}
              disabled={disabled}
              className={cn(
                'w-full justify-between font-normal text-start h-9 px-3 text-xs rounded-md bg-background border border-input hover:border-ring/50',
                allowClear && value && !disabled ? 'pe-14' : 'pe-8',
                !selectedOption && 'text-muted-foreground',
                disabled && 'opacity-50 cursor-not-allowed',
                triggerClassName,
              )}
            >
              <span className="truncate flex-1">
                {selectedOption ? (
                  <span className="inline-flex items-center gap-1.5 truncate max-w-full">
                    <span className="truncate text-foreground font-medium">
                      {selectedOption.label}
                    </span>
                    {selectedOption.badge && (
                      <Badge
                        variant="secondary"
                        className={cn(
                          'shrink-0 px-1.5 py-0 text-[10px] font-medium h-4',
                          selectedOption.badgeClassName,
                        )}
                      >
                        {selectedOption.badge}
                      </Badge>
                    )}
                  </span>
                ) : (
                  placeholder
                )}
              </span>
            </Button>
          </PopoverTrigger>

          <div className="pointer-events-none absolute end-2.5 flex items-center gap-1 text-muted-foreground">
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {allowClear && value && !disabled && (
              <button
                type="button"
                onClick={handleClear}
                className="pointer-events-auto p-0.5 rounded-full hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
                title={clearSelectionTitle}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" />
          </div>
        </div>

        <PopoverContent
          className="w-[--radix-popover-trigger-width] min-w-[320px] p-0 border border-border bg-popover"
          align="start"
        >
          {/* Search Input */}
          <div className="flex items-center border-b border-border/60 px-3 py-2 bg-muted/20">
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0 me-2" />
            <input
              ref={searchInputRef}
              type="text"
              className="w-full bg-transparent text-xs placeholder:text-muted-foreground focus:outline-none"
              placeholder={searchPlaceholder}
              value={effectiveSearch}
              onChange={(e) => setSearch(e.target.value)}
            />
            {effectiveSearch && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-muted-foreground hover:text-foreground p-0.5"
                title={clearLabel}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Filter Bar */}
          {((filters && filters.length > 0) || toggleFilter) && (
            <div className="border-b border-border/60 px-2.5 py-2 bg-muted/10 space-y-1.5">
              {filters && filters.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5">
                  {filters.map((f) => (
                    <select
                      key={f.key}
                      aria-label={f.label}
                      value={f.value}
                      onChange={(e) => f.onChange(e.target.value)}
                      className="h-7 rounded border border-input bg-background px-1.5 text-[11px] truncate"
                    >
                      {f.options.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                {toggleFilter ? (
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={toggleFilter.checked}
                      onChange={(e) => toggleFilter.onChange(e.target.checked)}
                      className="rounded border-input h-3.5 w-3.5"
                    />
                    <span>{toggleFilter.label}</span>
                  </label>
                ) : (
                  <span />
                )}

                {hasActiveFilters && onClearFilters && (
                  <button
                    type="button"
                    onClick={onClearFilters}
                    className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5"
                  >
                    <X className="h-3 w-3" />
                    {clearFiltersLabel}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Options List */}
          <div
            onWheel={(e) => e.stopPropagation()}
            className="max-h-64 overflow-y-auto p-1 space-y-0.5"
          >
            {allowClear && value && (
              <button
                type="button"
                onClick={() => handleSelect('')}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md text-muted-foreground hover:bg-muted/60 text-start italic"
              >
                <X className="h-3.5 w-3.5 shrink-0" />
                <span>{clearLabel}</span>
              </button>
            )}

            {isLoading && filteredOptions.length === 0 ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Loading...</span>
              </div>
            ) : filteredOptions.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground px-3">{emptyText}</div>
            ) : (
              filteredOptions.map((option) => {
                const isSelected = option.value === value
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={option.disabled}
                    onClick={() => {
                      if (!option.disabled) handleSelect(option.value)
                    }}
                    className={cn(
                      'w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-start transition-colors hover:bg-accent/60',
                      isSelected && 'bg-primary/10 text-primary font-medium',
                      option.disabled && 'opacity-40 cursor-not-allowed',
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <Check
                        className={cn(
                          'h-3.5 w-3.5 shrink-0',
                          isSelected ? 'opacity-100 text-primary' : 'opacity-0',
                        )}
                      />
                      <div className="flex flex-col min-w-0 flex-1">
                        <span
                          className={cn(
                            'truncate',
                            isSelected
                              ? 'font-semibold text-foreground'
                              : 'text-popover-foreground',
                          )}
                        >
                          {option.label}
                        </span>
                        {option.subLabel && (
                          <span className="text-[11px] text-muted-foreground truncate">
                            {option.subLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    {option.badge && (
                      <span
                        className={cn(
                          'ms-2 shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-secondary text-secondary-foreground border border-border',
                          option.badgeClassName,
                        )}
                      >
                        {option.badge}
                      </span>
                    )}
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

export interface FilterableMultiOption {
  value: string
  label: string
  subLabel?: string
  badge?: string
  badgeClassName?: string
  keywords?: string[]
  disabled?: boolean
}

export interface FilterableMultiComboboxProps {
  options: FilterableMultiOption[]
  values: string[]
  onChange: (values: string[]) => void
  placeholder: string
  searchPlaceholder: string
  emptyText: string
  clearLabel: string
  selectedSummaryLabel?: (count: number) => string
  disabled?: boolean
  isLoading?: boolean
  filters?: FilterableComboboxFilter[]
  onClearFilters?: () => void
  clearFiltersLabel?: string
  hasActiveFilters?: boolean
  allowManualEntry?: boolean
  manualEntryLabel?: (query: string) => string
  normalizeManualValue?: (query: string) => string
  className?: string
  triggerClassName?: string
  id?: string
}

export function FilterableMultiCombobox({
  options,
  values,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyText,
  clearLabel,
  selectedSummaryLabel,
  disabled = false,
  isLoading = false,
  filters,
  onClearFilters,
  clearFiltersLabel = 'Clear filters',
  hasActiveFilters = false,
  allowManualEntry = false,
  manualEntryLabel,
  normalizeManualValue,
  className,
  triggerClassName,
  id,
}: FilterableMultiComboboxProps) {
  const [open, setOpen] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const searchInputRef = React.useRef<HTMLInputElement>(null)

  const optionByValue = React.useMemo(() => {
    const map = new Map<string, FilterableMultiOption>()
    for (const opt of options) {
      map.set(opt.value, opt)
    }
    return map
  }, [options])

  const filteredOptions = React.useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return options
    return options.filter((opt) => {
      if (opt.label.toLowerCase().includes(query)) return true
      if (opt.subLabel?.toLowerCase().includes(query)) return true
      if (opt.badge?.toLowerCase().includes(query)) return true
      if (opt.keywords?.some((k) => k.toLowerCase().includes(query))) return true
      return false
    })
  }, [options, search])

  const normalizedManualQuery = React.useMemo(() => {
    const trimmed = search.trim()
    if (!trimmed) return ''
    return normalizeManualValue ? normalizeManualValue(trimmed) : trimmed
  }, [search, normalizeManualValue])

  const canAddManual = React.useMemo(() => {
    if (!allowManualEntry || !normalizedManualQuery) return false
    if (values.includes(normalizedManualQuery)) return false
    return !options.some(
      (o) =>
        o.value.toUpperCase() === normalizedManualQuery.toUpperCase() ||
        o.label.toUpperCase() === normalizedManualQuery.toUpperCase(),
    )
  }, [allowManualEntry, normalizedManualQuery, values, options])

  React.useEffect(() => {
    if (open) {
      const timer = setTimeout(() => searchInputRef.current?.focus(), 0)
      return () => clearTimeout(timer)
    }
    setSearch('')
  }, [open])

  const toggleValue = (val: string) => {
    if (values.includes(val)) {
      onChange(values.filter((v) => v !== val))
    } else {
      onChange([...values, val])
    }
  }

  const handleClearAll = (e: React.MouseEvent) => {
    e.stopPropagation()
    onChange([])
  }

  const handleAddManual = () => {
    if (!canAddManual) return
    onChange([...values, normalizedManualQuery])
    setSearch('')
  }

  return (
    <div className={cn('relative w-full space-y-1.5', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <div className="relative flex items-center">
          <PopoverTrigger asChild>
            <Button
              id={id}
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={open}
              disabled={disabled}
              className={cn(
                'w-full justify-between font-normal text-start h-9 px-3 text-xs rounded-md bg-background border border-input hover:border-ring/50',
                values.length > 0 && !disabled ? 'pe-14' : 'pe-8',
                values.length === 0 && 'text-muted-foreground',
                disabled && 'opacity-50 cursor-not-allowed',
                triggerClassName,
              )}
            >
              <span className="truncate flex-1">
                {values.length > 0 ? (
                  <span className="text-foreground font-medium">
                    {selectedSummaryLabel
                      ? selectedSummaryLabel(values.length)
                      : `${values.length} selected`}
                  </span>
                ) : (
                  placeholder
                )}
              </span>
            </Button>
          </PopoverTrigger>

          <div className="pointer-events-none absolute end-2.5 flex items-center gap-1 text-muted-foreground">
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {values.length > 0 && !disabled && (
              <button
                type="button"
                onClick={handleClearAll}
                className="pointer-events-auto p-0.5 rounded-full hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
                title={clearLabel}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" />
          </div>
        </div>

        <PopoverContent
          className="w-[--radix-popover-trigger-width] min-w-[320px] p-0 border border-border bg-popover"
          align="start"
        >
          {/* Search Header */}
          <div className="flex items-center border-b border-border/60 px-3 py-2 bg-muted/20">
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0 me-2" />
            <input
              ref={searchInputRef}
              type="text"
              className="w-full bg-transparent text-xs placeholder:text-muted-foreground focus:outline-none"
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && canAddManual) {
                  e.preventDefault()
                  handleAddManual()
                }
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-muted-foreground hover:text-foreground p-0.5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Filter Bar */}
          {filters && filters.length > 0 && (
            <div className="border-b border-border/60 px-2.5 py-2 bg-muted/10 space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                {filters.map((f) => (
                  <select
                    key={f.key}
                    aria-label={f.label}
                    value={f.value}
                    onChange={(e) => f.onChange(e.target.value)}
                    className="h-7 rounded border border-input bg-background px-1.5 text-[11px] truncate"
                  >
                    {f.options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ))}
              </div>
              {hasActiveFilters && onClearFilters && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onClearFilters}
                    className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5"
                  >
                    <X className="h-3 w-3" />
                    {clearFiltersLabel}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* List */}
          <div
            onWheel={(e) => e.stopPropagation()}
            className="max-h-64 overflow-y-auto p-1 space-y-0.5"
          >
            {values.length > 0 && (
              <button
                type="button"
                onClick={() => onChange([])}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md text-muted-foreground hover:bg-muted/60 text-start italic"
              >
                <X className="h-3.5 w-3.5 shrink-0" />
                <span>{clearLabel}</span>
              </button>
            )}

            {canAddManual && (
              <button
                type="button"
                onClick={handleAddManual}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md bg-primary/10 text-primary hover:bg-primary/15 text-start font-medium"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {manualEntryLabel
                    ? manualEntryLabel(normalizedManualQuery)
                    : `Add "${normalizedManualQuery}"`}
                </span>
              </button>
            )}

            {filteredOptions.length === 0 && !canAddManual ? (
              <div className="py-6 text-center text-xs text-muted-foreground px-3">{emptyText}</div>
            ) : (
              filteredOptions.map((option) => {
                const isSelected = values.includes(option.value)
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={option.disabled}
                    onClick={() => {
                      if (!option.disabled) toggleValue(option.value)
                    }}
                    className={cn(
                      'w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs text-start transition-colors hover:bg-accent/60',
                      isSelected && 'bg-primary/10 text-primary font-medium',
                      option.disabled && 'opacity-40 cursor-not-allowed',
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className={cn(
                          'h-3.5 w-3.5 shrink-0 rounded border flex items-center justify-center',
                          isSelected
                            ? 'bg-primary border-primary text-primary-foreground'
                            : 'border-input bg-background',
                        )}
                      >
                        {isSelected && <Check className="h-2.5 w-2.5" />}
                      </span>
                      <div className="flex flex-col min-w-0 flex-1">
                        <span
                          className={cn(
                            'truncate',
                            isSelected
                              ? 'font-semibold text-foreground'
                              : 'text-popover-foreground',
                          )}
                        >
                          {option.label}
                        </span>
                        {option.subLabel && (
                          <span className="text-[11px] text-muted-foreground truncate">
                            {option.subLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    {option.badge && (
                      <span
                        className={cn(
                          'ms-2 shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-secondary text-secondary-foreground border border-border',
                          option.badgeClassName,
                        )}
                      >
                        {option.badge}
                      </span>
                    )}
                  </button>
                )
              })
            )}
          </div>
        </PopoverContent>
      </Popover>

      {/* Selected pills */}
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {values.map((val) => {
            const opt = optionByValue.get(val)
            return (
              <Badge
                key={val}
                variant="secondary"
                className="text-[11px] font-normal py-0.5 ps-2 pe-1 gap-1 max-w-full"
              >
                <span className="truncate max-w-[200px]">{opt ? opt.label : val}</span>
                {opt?.badge && <span className="text-[9px] uppercase opacity-75">{opt.badge}</span>}
                <button
                  type="button"
                  onClick={() => toggleValue(val)}
                  className="rounded-full p-0.5 hover:bg-muted-foreground/20 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )
          })}
        </div>
      )}
    </div>
  )
}
