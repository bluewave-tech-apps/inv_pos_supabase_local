import * as React from 'react'
import { format, parse, isValid, subDays, startOfMonth, endOfMonth } from 'date-fns'
import { arEG } from 'date-fns/locale'
import { useTranslation } from 'react-i18next'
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
  placeholder,
  disabled = false,
  allowClear = true,
  className,
  id,
}: DateRangePickerProps) {
  const { t, i18n } = useTranslation()
  const resolvedPlaceholder = placeholder ?? t('common.dateRange.placeholder', 'Select date range')
  const dateLocale = i18n.language?.startsWith('ar') ? arEG : undefined
  const [open, setOpen] = React.useState(false)
  const [isMobile, setIsMobile] = React.useState(false)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const [isInDialog, setIsInDialog] = React.useState(false)

  React.useEffect(() => {
    setIsInDialog(Boolean(containerRef.current?.closest('[role="dialog"]')))
  }, [])

  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(max-width: 639px)')
    setIsMobile(mq.matches)
    const onChangeMq = (e: MediaQueryListEvent) => setIsMobile(e.matches)
    mq.addEventListener('change', onChangeMq)
    return () => mq.removeEventListener('change', onChangeMq)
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

  const showClear = allowClear && Boolean(selectedRange?.from) && !disabled

  return (
    <div ref={containerRef} className="relative w-full">
      <Popover open={open} onOpenChange={setOpen} modal={isInDialog}>
        <div className="relative w-full">
          <PopoverTrigger asChild>
            <Button
              id={id}
              type="button"
              variant="outline"
              disabled={disabled}
              className={cn(
                'w-full justify-start text-start font-normal h-(--control-h) px-3 text-base sm:text-sm rounded-[8px] bg-card border border-input hover:border-border-strong',
                showClear && 'pe-9',
                !selectedRange?.from && 'text-muted-foreground',
                disabled && 'opacity-50 cursor-not-allowed',
                className
              )}
            >
              <div className="flex items-center gap-2 truncate">
                <CalendarIcon className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden="true" />
                <span className="truncate">
                  {selectedRange?.from ? (
                    selectedRange.to ? (
                      <>
                        {format(selectedRange.from, 'LLL dd, y', { locale: dateLocale })} -{' '}
                        {format(selectedRange.to, 'LLL dd, y', { locale: dateLocale })}
                      </>
                    ) : (
                      format(selectedRange.from, 'LLL dd, y', { locale: dateLocale })
                    )
                  ) : (
                    resolvedPlaceholder
                  )}
                </span>
              </div>
            </Button>
          </PopoverTrigger>

          {showClear && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={handleClear}
              className="absolute end-1.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full hover:bg-secondary text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors cursor-pointer"
              title={t('common.dateRange.clearRange', 'Clear date range')}
              aria-label={t('common.dateRange.clearRange', 'Clear date range')}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
        <PopoverContent className="w-auto max-w-[calc(100vw-1rem)] p-0" align="start">
          {/* Preset Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 p-2 border-b border-border bg-muted/30 text-xs">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-xs px-2.5"
              onClick={() => applyPreset('today')}
            >
              {t('common.dateRange.today', 'Today')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-xs px-2.5"
              onClick={() => applyPreset('last7')}
            >
              {t('common.dateRange.last7Days', 'Last 7 Days')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-xs px-2.5"
              onClick={() => applyPreset('last30')}
            >
              {t('common.dateRange.last30Days', 'Last 30 Days')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-xs px-2.5"
              onClick={() => applyPreset('thisMonth')}
            >
              {t('common.dateRange.thisMonth', 'This Month')}
            </Button>
          </div>

          <Calendar
            mode="range"
            selected={selectedRange}
            onSelect={handleSelect}
            numberOfMonths={isMobile ? 1 : 2}
            autoFocus
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}

