import * as React from 'react'
import { format, parse, isValid } from 'date-fns'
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
  className?: string
  id?: string
}

export function DatePicker({
  value,
  onChange,
  placeholder = 'Pick a date',
  minDate,
  maxDate,
  disabled = false,
  allowClear = false,
  className,
  id,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)

  // Parse value to Date
  const selectedDate = React.useMemo(() => {
    if (!value) return undefined
    if (value instanceof Date) return isValid(value) ? value : undefined
    if (typeof value === 'string') {
      const parsed = parse(value, 'yyyy-MM-dd', new Date())
      return isValid(parsed) ? parsed : undefined
    }
    return undefined
  }, [value])

  const parsedMinDate = React.useMemo(() => {
    if (!minDate) return undefined
    if (minDate instanceof Date) return minDate
    const parsed = parse(minDate, 'yyyy-MM-dd', new Date())
    return isValid(parsed) ? parsed : undefined
  }, [minDate])

  const parsedMaxDate = React.useMemo(() => {
    if (!maxDate) return undefined
    if (maxDate instanceof Date) return maxDate
    const parsed = parse(maxDate, 'yyyy-MM-dd', new Date())
    return isValid(parsed) ? parsed : undefined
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
    e.stopPropagation()
    onChange('')
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn(
            'w-full justify-between text-left font-normal h-9 px-3 text-sm bg-background border border-input hover:border-slate-400 dark:hover:border-slate-600',
            !selectedDate && 'text-muted-foreground',
            disabled && 'opacity-50 cursor-not-allowed',
            className
          )}
        >
          <div className="flex items-center gap-2 truncate">
            <CalendarIcon className="h-4 w-4 shrink-0 opacity-60" />
            <span className="truncate">
              {selectedDate ? format(selectedDate, 'PPP') : placeholder}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0 text-muted-foreground">
            {allowClear && selectedDate && !disabled && (
              <span
                role="button"
                tabIndex={0}
                onClick={handleClear}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onChange('')
                  }
                }}
                className="p-0.5 rounded-sm hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
                title="Clear date"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selectedDate}
          onSelect={handleSelect}
          disabled={(date) => {
            if (parsedMinDate && date < parsedMinDate) return true
            if (parsedMaxDate && date > parsedMaxDate) return true
            return false
          }}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  )
}

