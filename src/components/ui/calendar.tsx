import * as React from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react'
import { DayPicker, getDefaultClassNames } from 'react-day-picker'
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button'

export type CalendarProps = React.ComponentProps<typeof DayPicker>

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  captionLayout = 'dropdown',
  startMonth,
  endMonth,
  ...props
}: CalendarProps) {
  const defaultClassNames = getDefaultClassNames()
  const currentYear = new Date().getFullYear()
  const resolvedStartMonth = startMonth ?? new Date(currentYear - 50, 0, 1)
  const resolvedEndMonth = endMonth ?? new Date(currentYear + 25, 11, 31)

  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      captionLayout={captionLayout}
      startMonth={resolvedStartMonth}
      endMonth={resolvedEndMonth}
      className={cn('p-3', className)}
      classNames={{
        root: cn(defaultClassNames.root, 'bg-background text-foreground'),
        months: cn(defaultClassNames.months, 'flex flex-col sm:flex-row gap-4 relative'),
        month: cn(defaultClassNames.month, 'space-y-4'),
        month_caption: cn(
          defaultClassNames.month_caption,
          'flex justify-center pt-1 px-8 relative items-center text-sm font-medium min-h-8'
        ),
        caption_label: cn(
          defaultClassNames.caption_label,
          'inline-flex items-center gap-1 text-xs font-semibold text-foreground select-none'
        ),
        dropdowns: cn(
          defaultClassNames.dropdowns,
          'inline-flex items-center justify-center gap-1.5'
        ),
        dropdown_root: cn(
          defaultClassNames.dropdown_root,
          'relative inline-flex items-center rounded-md border border-input bg-background px-2 py-1 text-xs font-medium hover:bg-muted transition-colors'
        ),
        dropdown: cn(
          defaultClassNames.dropdown,
          'absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10 bg-popover text-popover-foreground'
        ),
        months_dropdown: cn(defaultClassNames.months_dropdown),
        years_dropdown: cn(defaultClassNames.years_dropdown),
        nav: cn(defaultClassNames.nav, 'flex items-center gap-1'),
        button_previous: cn(
          buttonVariants({ variant: 'ghost', size: 'icon' }),
          'h-8 w-8 min-h-8 min-w-8 bg-transparent p-0 opacity-75 hover:opacity-100 absolute start-1 top-1 z-10'
        ),
        button_next: cn(
          buttonVariants({ variant: 'ghost', size: 'icon' }),
          'h-8 w-8 min-h-8 min-w-8 bg-transparent p-0 opacity-75 hover:opacity-100 absolute end-1 top-1 z-10'
        ),
        month_grid: cn(defaultClassNames.month_grid, 'w-full border-collapse space-y-1'),
        weekdays: cn(defaultClassNames.weekdays, 'flex'),
        weekday: cn(
          defaultClassNames.weekday,
          'text-muted-foreground rounded-md w-8 font-normal text-[0.8rem] text-center'
        ),
        weeks: cn(defaultClassNames.weeks, 'w-full border-collapse space-y-1'),
        week: cn(defaultClassNames.week, 'flex w-full mt-2'),
        day: cn(
          defaultClassNames.day,
          'relative p-0 text-center text-sm focus-within:relative focus-within:z-20'
        ),
        day_button: cn(
          buttonVariants({ variant: 'ghost' }),
          'h-8 w-8 p-0 font-normal aria-selected:opacity-100 rounded-md hover:bg-muted hover:text-foreground transition-colors'
        ),
        selected: cn(
          defaultClassNames.selected,
          '[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary-hover [&>button]:hover:text-primary-foreground [&>button]:font-semibold [&>button]:rounded-full'
        ),
        today: cn(defaultClassNames.today, '[&>button]:border [&>button]:border-primary/50 [&>button]:font-semibold [&>button]:text-primary-text'),
        outside: cn(
          defaultClassNames.outside,
          'text-muted-foreground opacity-40 aria-selected:bg-accent/50 aria-selected:text-muted-foreground aria-selected:opacity-30'
        ),
        disabled: cn(defaultClassNames.disabled, 'text-muted-foreground opacity-30 cursor-not-allowed'),
        hidden: cn(defaultClassNames.hidden, 'invisible'),
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className: chevronClassName }) => {
          if (orientation === 'left') {
            return <ChevronLeft className={cn('h-4 w-4 rtl:rotate-180', chevronClassName)} aria-hidden="true" />
          }
          if (orientation === 'right') {
            return <ChevronRight className={cn('h-4 w-4 rtl:rotate-180', chevronClassName)} aria-hidden="true" />
          }
          if (orientation === 'up') {
            return <ChevronUp className={cn('h-3.5 w-3.5', chevronClassName)} aria-hidden="true" />
          }
          return <ChevronDown className={cn('h-3.5 w-3.5 opacity-70', chevronClassName)} aria-hidden="true" />
        },
      }}
      {...props}
    />
  )
}
Calendar.displayName = 'Calendar'

export { Calendar }

