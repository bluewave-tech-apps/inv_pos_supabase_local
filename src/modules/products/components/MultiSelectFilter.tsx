import { useMemo, useState } from 'react'
import { Check, ChevronsUpDown, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export interface MultiSelectOption {
  value: string
  label: string
  subLabel?: string
  count?: number
  keywords?: string[]
}

export interface MultiSelectPinnedToggle {
  label: string
  description?: string
  checked: boolean
  onToggle: () => void
}

interface MultiSelectFilterProps {
  options: MultiSelectOption[]
  selectedValues: string[]
  onChange: (nextValues: string[]) => void
  placeholder: string
  searchPlaceholder: string
  emptyMessage: string
  selectAllLabel: string
  clearLabel: string
  selectedCountLabel: (count: number) => string
  overflowLabel: (count: number) => string
  pinnedToggle?: MultiSelectPinnedToggle
  disabled?: boolean
  loading?: boolean
  loadingLabel?: string
  id?: string
}

const MAX_VISIBLE_BADGES = 6

export function MultiSelectFilter({
  options,
  selectedValues,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyMessage,
  selectAllLabel,
  clearLabel,
  selectedCountLabel,
  overflowLabel,
  pinnedToggle,
  disabled = false,
  loading = false,
  loadingLabel,
  id,
}: MultiSelectFilterProps) {
  const [open, setOpen] = useState(false)

  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues])
  const optionMap = useMemo(
    () => new Map(options.map((opt) => [opt.value, opt])),
    [options],
  )

  const totalSelectedCount =
    selectedValues.length + (pinnedToggle?.checked ? 1 : 0)

  const toggleValue = (value: string) => {
    if (selectedSet.has(value)) {
      onChange(selectedValues.filter((v) => v !== value))
    } else {
      onChange([...selectedValues, value])
    }
  }

  const handleSelectAll = () => {
    onChange(options.map((o) => o.value))
  }

  const handleClear = () => {
    onChange([])
    if (pinnedToggle?.checked) {
      pinnedToggle.onToggle()
    }
  }

  const visibleSelectedValues = selectedValues.slice(0, MAX_VISIBLE_BADGES)
  const hiddenCount = Math.max(0, selectedValues.length - MAX_VISIBLE_BADGES)

  return (
    <div className="space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            disabled={disabled || loading}
            className={cn(
              'w-full justify-between font-normal h-10 px-3 text-xs',
              totalSelectedCount === 0 && 'text-muted-foreground',
            )}
          >
            <span className="truncate text-start">
              {loading && loadingLabel
                ? loadingLabel
                : totalSelectedCount > 0
                  ? selectedCountLabel(totalSelectedCount)
                  : placeholder}
            </span>
            <ChevronsUpDown className="ms-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="w-[var(--radix-popover-trigger-width)] min-w-[260px] p-0"
          align="start"
        >
          <Command className="border-0 rounded-[14px]">
            <CommandInput placeholder={searchPlaceholder} />
            <CommandList className="max-h-[260px]">
              {pinnedToggle && (
                <>
                  <CommandGroup>
                    <CommandItem
                      value={`__pinned__ ${pinnedToggle.label}`}
                      onSelect={() => pinnedToggle.onToggle()}
                      className="gap-2.5"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-input transition-colors',
                          pinnedToggle.checked &&
                            'border-primary bg-primary text-primary-foreground',
                        )}
                      >
                        {pinnedToggle.checked && (
                          <Check className="h-3 w-3 stroke-[2.75]" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-xs truncate">
                          {pinnedToggle.label}
                        </div>
                        {pinnedToggle.description && (
                          <div className="text-[11px] text-muted-foreground truncate">
                            {pinnedToggle.description}
                          </div>
                        )}
                      </div>
                    </CommandItem>
                  </CommandGroup>
                  <CommandSeparator />
                </>
              )}

              <CommandEmpty>{emptyMessage}</CommandEmpty>
              <CommandGroup>
                {options.map((opt) => {
                  const isSelected = selectedSet.has(opt.value)
                  const searchValue = [
                    opt.label,
                    opt.subLabel ?? '',
                    ...(opt.keywords ?? []),
                  ].join(' ')

                  return (
                    <CommandItem
                      key={opt.value}
                      value={searchValue}
                      onSelect={() => toggleValue(opt.value)}
                      className="gap-2.5"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border border-input transition-colors',
                          isSelected &&
                            'border-primary bg-primary text-primary-foreground',
                        )}
                      >
                        {isSelected && (
                          <Check className="h-3 w-3 stroke-[2.75]" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium">
                          {opt.label}
                        </div>
                        {opt.subLabel && (
                          <div className="truncate text-[10px] font-mono text-muted-foreground">
                            {opt.subLabel}
                          </div>
                        )}
                      </div>
                      {typeof opt.count === 'number' && (
                        <span className="ms-auto shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                          {opt.count}
                        </span>
                      )}
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            </CommandList>

            <div className="flex items-center justify-between border-t border-border px-2 py-1.5 bg-muted/30">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                disabled={options.length === 0 || selectedValues.length === options.length}
                onClick={handleSelectAll}
              >
                {selectAllLabel}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                disabled={totalSelectedCount === 0}
                onClick={handleClear}
              >
                {clearLabel}
              </Button>
            </div>
          </Command>
        </PopoverContent>
      </Popover>

      {totalSelectedCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {pinnedToggle?.checked && (
            <Badge
              variant="secondary"
              className="gap-1 py-0.5 pe-1 text-[11px] font-normal"
            >
              <span className="truncate max-w-[180px]">{pinnedToggle.label}</span>
              <button
                type="button"
                onClick={pinnedToggle.onToggle}
                aria-label={`${clearLabel}: ${pinnedToggle.label}`}
                className="rounded-full p-0.5 hover:bg-muted-foreground/20 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          {visibleSelectedValues.map((value) => {
            const option = optionMap.get(value)
            const displayLabel = option?.label ?? value
            return (
              <Badge
                key={value}
                variant="secondary"
                className="gap-1 py-0.5 pe-1 text-[11px] font-normal"
              >
                <span className="truncate max-w-[200px]">{displayLabel}</span>
                <button
                  type="button"
                  onClick={() => toggleValue(value)}
                  aria-label={`${clearLabel}: ${displayLabel}`}
                  className="rounded-full p-0.5 hover:bg-muted-foreground/20 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            )
          })}
          {hiddenCount > 0 && (
            <Badge variant="outline" className="text-[11px] font-normal">
              {overflowLabel(hiddenCount)}
            </Badge>
          )}
        </div>
      )}
    </div>
  )
}
