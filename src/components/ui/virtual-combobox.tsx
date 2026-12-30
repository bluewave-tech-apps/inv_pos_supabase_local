import * as React from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronsUpDown, Search, X, Loader2 } from 'lucide-react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

export interface VirtualComboboxOption {
  value: string
  label: string
  code?: string
  subLabel?: string
  badge?: string
  badgeVariant?: 'default' | 'success' | 'secondary' | 'warning' | 'outline'
  keywords?: string[]
  disabled?: boolean
}

export interface VirtualComboboxProps {
  options: VirtualComboboxOption[]
  value?: string | null
  onChange: (value: string) => void
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  disabled?: boolean
  isLoading?: boolean
  allowClear?: boolean
  clearLabel?: string
  className?: string
  triggerClassName?: string
  popoverWidth?: string | number
  modal?: boolean
  error?: boolean
  id?: string
}

export function VirtualCombobox({
  options,
  value,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyText,
  disabled = false,
  isLoading = false,
  allowClear = true,
  clearLabel,
  className,
  triggerClassName,
  popoverWidth,
  modal = false,
  error = false,
  id,
}: VirtualComboboxProps) {
  const { t } = useTranslation()
  const resolvedPlaceholder = placeholder ?? t('common.combobox.placeholder')
  const resolvedSearchPlaceholder = searchPlaceholder ?? t('common.combobox.searchPlaceholder')
  const resolvedEmptyText = emptyText ?? t('common.combobox.emptyText')
  const resolvedClearLabel = clearLabel ?? t('common.combobox.noneOption')
  const generatedId = React.useId()
  const listboxId = `${id ?? generatedId}-listbox`
  const [open, setOpen] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const [focusedIndex, setFocusedIndex] = React.useState(0)
  const listRef = React.useRef<HTMLDivElement>(null)

  // Find selected option
  const selectedOption = React.useMemo(() => {
    if (!value) return null
    return options.find((opt) => opt.value === value) || null
  }, [options, value])

  // Filter options based on search query
  const filteredOptions = React.useMemo(() => {
    if (!search.trim()) return options
    const query = search.toLowerCase().trim()
    return options.filter((opt) => {
      if (opt.label.toLowerCase().includes(query)) return true
      if (opt.code && opt.code.toLowerCase().includes(query)) return true
      if (opt.subLabel && opt.subLabel.toLowerCase().includes(query)) return true
      if (opt.badge && opt.badge.toLowerCase().includes(query)) return true
      if (opt.keywords?.some((k) => k.toLowerCase().includes(query))) return true
      return false
    })
  }, [options, search])

  // Virtualizer for smooth rendering of thousands of options
  const rowVirtualizer = useVirtualizer({
    count: filteredOptions.length,
    getScrollElement: () => listRef.current,
    estimateSize: () => 48,
    overscan: 8,
  })

  // Reset search when opening/closing
  React.useEffect(() => {
    if (!open) {
      setSearch('')
      setFocusedIndex(0)
    }
  }, [open])

  // Keep focused item within bounds
  React.useEffect(() => {
    if (focusedIndex >= filteredOptions.length) {
      setFocusedIndex(Math.max(0, filteredOptions.length - 1))
    }
  }, [filteredOptions.length, focusedIndex])

  const handleSelect = (val: string) => {
    onChange(val)
    setOpen(false)
  }

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation()
    onChange('')
  }

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === ' ') {
        e.preventDefault()
        setOpen(true)
      }
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setFocusedIndex((prev) => {
        const next = prev + 1 >= filteredOptions.length ? 0 : prev + 1
        rowVirtualizer.scrollToIndex(next, { align: 'auto' })
        return next
      })
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setFocusedIndex((prev) => {
        const next = prev - 1 < 0 ? Math.max(0, filteredOptions.length - 1) : prev - 1
        rowVirtualizer.scrollToIndex(next, { align: 'auto' })
        return next
      })
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const item = filteredOptions[focusedIndex]
      if (item && !item.disabled) {
        handleSelect(item.value)
      }
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
    }
  }

  return (
    <div className={cn('relative w-full', className)}>
      <Popover open={open} onOpenChange={setOpen} modal={modal}>
        <div className="relative w-full">
          <PopoverTrigger asChild>
            <Button
              id={id}
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={open}
              aria-controls={open ? listboxId : undefined}
              aria-invalid={error || undefined}
              disabled={disabled || isLoading}
              onKeyDown={handleKeyDown}
              className={cn(
                'w-full justify-between font-normal text-start h-(--control-h) px-3 text-base sm:text-sm rounded-[8px] bg-card border transition-colors',
                allowClear && selectedOption && !disabled ? 'pe-14' : 'pe-9',
                error
                  ? 'border-destructive focus-visible:ring-destructive'
                  : 'border-input hover:border-border-strong',
                !selectedOption && 'text-muted-foreground',
                disabled && 'opacity-50 cursor-not-allowed',
                triggerClassName
              )}
            >
              <span className="truncate flex-1 pe-2">
                {isLoading ? (
                  <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    {t('common.combobox.loading')}
                  </span>
                ) : selectedOption ? (
                  <span className="inline-flex items-center gap-2 truncate">
                    <span className="truncate text-foreground font-medium">
                      {selectedOption.label}
                    </span>
                    {selectedOption.badge && (
                      <span className="shrink-0 px-1.5 py-0.5 bg-accent text-accent-foreground text-[10px] font-semibold rounded-full">
                        {selectedOption.badge}
                      </span>
                    )}
                  </span>
                ) : (
                  resolvedPlaceholder
                )}
              </span>

              <ChevronsUpDown className="h-4 w-4 opacity-50 shrink-0" aria-hidden="true" />
            </Button>
          </PopoverTrigger>

          {allowClear && selectedOption && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              aria-label={t('common.combobox.clearSelection')}
              title={t('common.combobox.clearSelection')}
              className="absolute end-8 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <PopoverContent
          className="w-(--radix-popover-trigger-width) min-w-[min(300px,calc(100vw-1.5rem))] max-w-[calc(100vw-1.5rem)] p-0 border border-border bg-popover"
          align="start"
          style={popoverWidth ? { width: popoverWidth } : undefined}
        >
          {/* Search Input Header */}
          <div className="flex items-center border-b border-border/60 px-3 py-2 bg-muted/20">
            <Search className="h-4 w-4 text-muted-foreground shrink-0 me-2" aria-hidden="true" />
            <input
              type="text"
              aria-label={resolvedSearchPlaceholder}
              aria-controls={listboxId}
              aria-activedescendant={
                filteredOptions[focusedIndex]
                  ? `${listboxId}-opt-${focusedIndex}`
                  : undefined
              }
              className="w-full bg-transparent text-base sm:text-sm placeholder:text-muted-foreground focus:outline-none"
              placeholder={resolvedSearchPlaceholder}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setFocusedIndex(0)
              }}
              onKeyDown={handleKeyDown}
              autoFocus
            />
            {search && (
              <button
                type="button"
                aria-label={t('common.clearSearch', 'Clear search')}
                onClick={() => setSearch('')}
                className="flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* List Area */}
          <div
            id={listboxId}
            role="listbox"
            aria-label={resolvedPlaceholder}
            ref={listRef}
            onWheel={(e) => e.stopPropagation()}
            className="max-h-72 overflow-y-auto p-1 divide-y divide-border/20"
            tabIndex={-1}
          >
            {allowClear && !search && (
              <div
                role="option"
                aria-selected={!value}
                onClick={() => handleSelect('')}
                className={cn(
                  'flex items-center gap-2 px-3 py-2 text-xs rounded-md cursor-pointer transition-colors text-muted-foreground hover:bg-muted/60',
                  !value && 'bg-muted/40 font-medium text-foreground'
                )}
              >
                <Check
                  aria-hidden="true"
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    !value ? 'opacity-100 text-primary-text' : 'opacity-0'
                  )}
                />
                <span className="italic">{resolvedClearLabel}</span>
              </div>
            )}

            {filteredOptions.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                {resolvedEmptyText}
              </div>
            ) : (
              <div
                style={{
                  height: `${rowVirtualizer.getTotalSize()}px`,
                  width: '100%',
                  position: 'relative',
                }}
              >
                {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                  const option = filteredOptions[virtualRow.index]
                  const isSelected = option.value === value
                  const isFocused = virtualRow.index === focusedIndex

                  return (
                    <div
                      key={option.value}
                      style={{
                        position: 'absolute',
                        top: 0,
                        insetInlineStart: 0,
                        width: '100%',
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                      className="px-0.5 py-0.5"
                    >
                      <div
                        id={`${listboxId}-opt-${virtualRow.index}`}
                        role="option"
                        aria-selected={isSelected}
                        aria-disabled={option.disabled || undefined}
                        onClick={() => {
                          if (!option.disabled) {
                            handleSelect(option.value)
                          }
                        }}
                        onMouseEnter={() => setFocusedIndex(virtualRow.index)}
                        className={cn(
                          'flex items-center justify-between px-2.5 py-1.5 h-full rounded-md text-xs cursor-pointer transition-colors',
                          isFocused && 'bg-accent/60 text-accent-foreground',
                          isSelected && 'bg-accent text-primary-text font-medium',
                          option.disabled && 'opacity-40 cursor-not-allowed'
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
                            <span
                              className={cn(
                                'truncate',
                                isSelected ? 'font-semibold text-foreground' : 'text-popover-foreground'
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
                          <span className="ms-2 shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-secondary text-secondary-foreground border border-border">
                            {option.badge}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}

