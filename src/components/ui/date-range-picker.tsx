import * as React from 'react'
import { format, parse, isValid, subDays, startOfMonth, endOfMonth } from 'date-fns'
import { Calendar as CalendarIcon, X } from 'lucide-react'
import type { DateRange } from 'react-day-picker'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

export interface DateRangeValue {
  from?: string | null
  to?: string | null
}

export interface DateRangePickerProps {
  value?: DateRangeValue
  onChange: (value: DateRangeValue) => void
  placeholder?: string
  disabled?: boolean
  allowClear?: boolean
  className?: string
  id?: string
}

export function DateRangePicker({
  value,
  onChange,
  placeholder = 'Select date range',
  disabled = false,
  allowClear = true,
  className,
  id,
}: DateRangePickerProps) {
  const [open, setOpen] = React.useState(false)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const [isInDialog, setIsInDialog] = React.useState(false)

  React.useEffect(() => {
    setIsInDialog(Boolean(containerRef.current?.closest('[role="dialog"]')))
  }, [])

  const selectedRange: DateRange | undefined = React.useMemo(() => {
    if (!value?.from) return undefined
    const fromDate = parse(value.from, 'yyyy-MM-dd', new Date())
    const toDate = value.to ? parse(value.to, 'yyyy-MM-dd', new Date()) : undefined
    return {
      from: isValid(fromDate) ? fromDate : undefined,
      to: toDate && isValid(toDate) ? toDate : undefined,
    }
  }, [value])

  const handleSelect = (range: DateRange | undefined) => {
    if (!range) {
      onChange({ from: null, to: null })
      return
    }
    const fromStr = range.from && isValid(range.from) ? format(range.from, 'yyyy-MM-dd') : null
    const toStr = range.to && isValid(range.to) ? format(range.to, 'yyyy-MM-dd') : null
    onChange({ from: fromStr, to: toStr })
  }

  const handleClear = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    onChange({ from: null, to: null })
  }

  const applyPreset = (preset: 'today' | 'last7' | 'last30' | 'thisMonth') => {
    const today = new Date()
    let fromDate: Date
    let toDate: Date = today

    switch (preset) {
      case 'today':
        fromDate = today
        break
      case 'last7':
        fromDate = subDays(today, 6)
        break
      case 'last30':
        fromDate = subDays(today, 29)
        break
      case 'thisMonth':
        fromDate = startOfMonth(today)
        toDate = endOfMonth(today)
        break
    }

    onChange({
      from: format(fromDate, 'yyyy-MM-dd'),
      to: format(toDate, 'yyyy-MM-dd'),
    })
    setOpen(false)
  }

  return (
    <div ref={containerRef} className="relative w-full">
      <Popover open={open} onOpenChange={setOpen} modal={isInDialog}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            className={cn(
              'w-full justify-between text-left font-normal h-8 px-2.5 text-xs bg-background border border-input hover:bg-muted/50',
              !selectedRange?.from && 'text-muted-foreground',
              disabled && 'opacity-50 cursor-not-allowed',
              className
            )}
          >
            <div className="flex items-center gap-2 truncate">
              <CalendarIcon className="h-3.5 w-3.5 shrink-0 opacity-60" />
              <span className="truncate">
                {selectedRange?.from ? (
                  selectedRange.to ? (
                    <>
                      {format(selectedRange.from, 'LLL dd, y')} -{' '}
                      {format(selectedRange.to, 'LLL dd, y')}
                    </>
                  ) : (
                    format(selectedRange.from, 'LLL dd, y')
                  )
                ) : (
                  placeholder
                )}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0 text-muted-foreground">
              {allowClear && selectedRange?.from && !disabled && (
                <span
                  role="button"
                  tabIndex={0}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={handleClear}
                  className="p-0.5 rounded-sm hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                  title="Clear date range"
                >
                  <X className="h-3 w-3" />
                </span>
              )}
            </div>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          {/* Preset Buttons */}
          <div className="flex items-center gap-1.5 p-2 border-b bg-muted/30 text-xs">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 text-[11px] px-2"
              onClick={() => applyPreset('today')}
            >
              Today
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 text-[11px] px-2"
              onClick={() => applyPreset('last7')}
            >
              Last 7 Days
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 text-[11px] px-2"
              onClick={() => applyPreset('last30')}
            >
              Last 30 Days
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 text-[11px] px-2"
              onClick={() => applyPreset('thisMonth')}
            >
              This Month
            </Button>
          </div>

          <Calendar
            mode="range"
            selected={selectedRange}
            onSelect={handleSelect}
            numberOfMonths={2}
            autoFocus
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}

