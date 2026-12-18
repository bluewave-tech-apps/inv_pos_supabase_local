import * as React from 'react'
import { Check, ChevronsUpDown, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'

export interface ComboboxOption {
  value: string
  label: string
  subLabel?: string
  badge?: string
  keywords?: string[]
  disabled?: boolean
}

export interface ComboboxProps {
  options: ComboboxOption[]
  value?: string | null
  onChange: (value: string) => void
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  disabled?: boolean
  allowClear?: boolean
  clearLabel?: string
  footerAction?: {
    label: string
    icon?: React.ReactNode
    onClick: () => void
  }
  className?: string
  triggerClassName?: string
  error?: boolean
  id?: string
}

export function Combobox({
  options,
  value,
  onChange,
  placeholder = 'Select an option...',
  searchPlaceholder = 'Type to search...',
  emptyText = 'No matching results found.',
  disabled = false,
  allowClear = false,
  clearLabel = 'None (Clear selection)',
  footerAction,
  className,
  triggerClassName,
  error = false,
  id,
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false)

  const selectedOption = React.useMemo(() => {
    if (!value) return null
    return options.find((opt) => opt.value === value) || null
  }, [options, value])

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
        <div className="relative w-full">
          <PopoverTrigger asChild>
            <Button
              id={id}
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={open}
              aria-invalid={error || undefined}
              disabled={disabled}
              className={cn(
                'w-full justify-between font-normal text-start h-(--control-h) px-3 text-base sm:text-sm rounded-[8px] bg-card border',
                allowClear && selectedOption && !disabled ? 'pe-14' : 'pe-9',
                error
                  ? 'border-destructive focus-visible:ring-destructive'
                  : 'border-input hover:border-border-strong',
                !selectedOption && 'text-muted-foreground',
                triggerClassName,
              )}
            >
              <span className="truncate flex-1 pe-2">
                {selectedOption ? (
                  <span className="inline-flex items-center gap-1.5 truncate">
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
                  placeholder
                )}
              </span>

              <ChevronsUpDown className="h-4 w-4 opacity-50 shrink-0" aria-hidden="true" />
            </Button>
          </PopoverTrigger>

          {allowClear && selectedOption && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              aria-label={clearLabel}
              title={clearLabel}
              className="absolute end-8 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <PopoverContent
          className="w-(--radix-popover-trigger-width) min-w-[min(280px,calc(100vw-1.5rem))] max-w-[calc(100vw-1.5rem)] p-0 border-border"
          align="start"
        >
          <Command
            filter={(val, search, keywords) => {
              const fullSearch = search.toLowerCase()
              if (val.toLowerCase().includes(fullSearch)) return 1
              if (keywords?.some((k) => k.toLowerCase().includes(fullSearch))) return 1
              return 0
            }}
          >
            <CommandInput placeholder={searchPlaceholder} />
            <CommandList className="max-h-64 overflow-y-auto">
              <CommandEmpty>{emptyText}</CommandEmpty>

              <CommandGroup>
                {allowClear && (
                  <CommandItem
                    value="none__clear__option"
                    onSelect={() => handleSelect('')}
                    className="text-muted-foreground italic text-xs py-2"
                  >
                    <Check
                      aria-hidden="true"
                      className={cn(
                        'me-2 h-4 w-4 shrink-0',
                        !value ? 'opacity-100 text-primary-text' : 'opacity-0',
                      )}
                    />
                    <span>{clearLabel}</span>
                  </CommandItem>
                )}

                {options.map((option) => {
                  const isSelected = option.value === value
                  return (
                    <CommandItem
                      key={option.value}
                      value={`${option.label} ${option.subLabel || ''} ${option.badge || ''}`}
                      keywords={option.keywords}
                      disabled={option.disabled}
                      onSelect={() => {
                        if (option.disabled) return
                        handleSelect(option.value)
                      }}
                      className={cn(
                        'flex items-center justify-between text-xs py-2',
                        option.disabled && 'opacity-50 cursor-not-allowed pointer-events-none'
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <Check
                          className={cn(
                            'h-4 w-4 shrink-0',
                            isSelected ? 'opacity-100 text-primary-text font-bold' : 'opacity-0',
                          )}
                        />
                        <div className="flex flex-col min-w-0 flex-1">
                          <span
                            className={cn(
                              'truncate',
                              isSelected ? 'font-semibold text-foreground' : 'text-popover-foreground',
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
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            </CommandList>

            {footerAction && (
              <>
                <CommandSeparator />
                <div className="p-1 bg-surface-subtle">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setOpen(false)
                      footerAction.onClick()
                    }}
                    className="w-full justify-start gap-2 h-8 text-xs text-primary-text hover:text-primary-text hover:bg-accent"
                  >
                    {footerAction.icon}
                    {footerAction.label}
                  </Button>
                </div>
              </>
            )}
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  )
}

