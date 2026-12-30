import * as React from 'react'
import { format, parse, isValid, startOfDay } from 'date-fns'
import { arEG } from 'date-fns/locale'
import { useTranslation } from 'react-i18next'
import { Calendar as CalendarIcon, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

export interface DatePickerProps {
  value?: string | Date | null
  onChange: (value: string) => void
  placeholder?: string
  minDate?: Date | string
  maxDate?: Date | string
  disabled?: boolean
  allowClear?: boolean
  modal?: boolean
  className?: string
  id?: string
}

export function DatePicker({
  value,
  onChange,
  placeholder,
  minDate,
  maxDate,
  disabled = false,
  allowClear = false,
  modal,
  className,
  id,
}: DatePickerProps) {
  const { t, i18n } = useTranslation()
  const resolvedPlaceholder = placeholder ?? t('common.datePicker.placeholder')
  const dateLocale = i18n.language?.startsWith('ar') ? arEG : undefined
  const [open, setOpen] = React.useState(false)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const [isInDialog, setIsInDialog] = React.useState(false)

  React.useEffect(() => {
    setIsInDialog(Boolean(containerRef.current?.closest('[role="dialog"]')))
  }, [])

  const effectiveModal = modal ?? isInDialog

  // Parse value to Date
  const selectedDate = React.useMemo(() => {
    if (!value) return undefined
    if (value instanceof Date) return isValid(value) ? startOfDay(value) : undefined
    if (typeof value === 'string') {
      const parsed = parse(value, 'yyyy-MM-dd', new Date())
      return isValid(parsed) ? startOfDay(parsed) : undefined
    }
    return undefined
  }, [value])

  const parsedMinDate = React.useMemo(() => {
    if (!minDate) return undefined
    if (minDate instanceof Date) return isValid(minDate) ? startOfDay(minDate) : undefined
    const parsed = parse(minDate, 'yyyy-MM-dd', new Date())
    return isValid(parsed) ? startOfDay(parsed) : undefined
  }, [minDate])

  const parsedMaxDate = React.useMemo(() => {
    if (!maxDate) return undefined
    if (maxDate instanceof Date) return isValid(maxDate) ? startOfDay(maxDate) : undefined
    const parsed = parse(maxDate, 'yyyy-MM-dd', new Date())
    return isValid(parsed) ? startOfDay(parsed) : undefined
  }, [maxDate])

  const handleSelect = (date: Date | undefined) => {
    if (date && isValid(date)) {
      onChange(format(date, 'yyyy-MM-dd'))
    } else {
      onChange('')
    }
    setOpen(false)
  }

  const handleClear = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    onChange('')
  }

  const showClear = allowClear && Boolean(selectedDate) && !disabled

  return (
    <div ref={containerRef} className="relative w-full">
      <Popover open={open} onOpenChange={setOpen} modal={effectiveModal}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            disabled={disabled}
            className={cn(
              'w-full justify-start text-start font-normal h-(--control-h) px-3 text-base sm:text-sm rounded-[8px] bg-card border border-input hover:border-border-strong',
              showClear && 'pe-9',
              !selectedDate && 'text-muted-foreground',
              disabled && 'opacity-50 cursor-not-allowed',
              className
            )}
          >
            <div className="flex items-center gap-2 truncate">
              <CalendarIcon className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
              <span className="truncate">
                {selectedDate ? format(selectedDate, 'PPP', { locale: dateLocale }) : resolvedPlaceholder}
              </span>
            </div>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={selectedDate}
            defaultMonth={selectedDate ?? parsedMinDate ?? new Date()}
            onSelect={handleSelect}
            disabled={(date) => {
              const day = startOfDay(date)
              if (parsedMinDate && day < parsedMinDate) return true
              if (parsedMaxDate && day > parsedMaxDate) return true
              return false
            }}
            autoFocus
          />
        </PopoverContent>
      </Popover>

      {showClear && (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={handleClear}
          className="absolute end-1.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full hover:bg-secondary text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors cursor-pointer"
          title={t('common.datePicker.clearDate')}
          aria-label={t('common.datePicker.clearDate')}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

