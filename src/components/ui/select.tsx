import * as React from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

interface SelectContextType {
  value: string
  onValueChange?: (val: string) => void
  open: boolean
  setOpen: React.Dispatch<React.SetStateAction<boolean>>
  disabled?: boolean
  labelsByValue: Map<string, React.ReactNode>
}

const SelectContext = React.createContext<SelectContextType | null>(null)

function collectItemLabels(
  nodes: React.ReactNode,
  map: Map<string, React.ReactNode>,
): void {
  React.Children.forEach(nodes, (child) => {
    if (!React.isValidElement(child)) return
    const props = child.props as { value?: string; children?: React.ReactNode }
    if (typeof props.value === 'string' && child.type === SelectItem) {
      map.set(props.value, props.children)
    }
    if (props.children) {
      collectItemLabels(props.children, map)
    }
  })
}

export function Select({
  value = '',
  onValueChange,
  disabled = false,
  children,
}: {
  value?: string
  onValueChange?: (val: string) => void
  disabled?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)

  const labelsByValue = React.useMemo(() => {
    const map = new Map<string, React.ReactNode>()
    collectItemLabels(children, map)
    return map
  }, [children])

  const handleOpenChange = React.useCallback(
    (next: boolean) => {
      if (!disabled) setOpen(next)
    },
    [disabled],
  )

  const effectiveOpen = disabled ? false : open

  const contextValue = React.useMemo<SelectContextType>(
    () => ({
      value,
      onValueChange,
      open: effectiveOpen,
      setOpen,
      disabled,
      labelsByValue,
    }),
    [value, onValueChange, effectiveOpen, disabled, labelsByValue],
  )

  return (
    <SelectContext.Provider value={contextValue}>
      <Popover modal={false} open={effectiveOpen} onOpenChange={handleOpenChange}>
        <div className="relative inline-block w-full">{children}</div>
      </Popover>
    </SelectContext.Provider>
  )
}

export const SelectTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { error?: boolean }
>(({ className, children, error = false, disabled: propDisabled, ...props }, ref) => {
  const ctx = React.useContext(SelectContext)
  const isDisabled = propDisabled ?? ctx?.disabled ?? false

  return (
    <PopoverTrigger asChild>
      <button
        type="button"
        ref={ref}
        role="combobox"
        aria-expanded={ctx?.open ?? false}
        disabled={isDisabled}
        className={cn(
          'flex h-9 w-full items-center justify-between gap-2 rounded-[8px] border bg-card px-3 py-1.5 text-xs text-foreground transition-colors focus:outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
          error
            ? 'border-destructive focus:ring-destructive'
            : 'border-input hover:border-border-strong',
          className,
        )}
        {...props}
      >
        <span className="flex-1 truncate text-start">{children}</span>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      </button>
    </PopoverTrigger>
  )
})
SelectTrigger.displayName = 'SelectTrigger'

export function SelectValue({ placeholder }: { placeholder?: string }) {
  const ctx = React.useContext(SelectContext)
  const val = ctx?.value ?? ''
  const label = val ? ctx?.labelsByValue.get(val) : null

  if (!val) {
    return <span className="truncate text-muted-foreground">{placeholder}</span>
  }

  return <span className="truncate">{label ?? val}</span>
}

export function SelectContent({
  className,
  children,
}: {
  className?: string
  children: React.ReactNode
}) {
  return (
    <PopoverContent
      align="start"
      className={cn(
        'w-[--radix-popover-trigger-width] min-w-[10rem] p-1 max-h-64 overflow-y-auto',
        className,
      )}
    >
      {children}
    </PopoverContent>
  )
}

export function SelectItem({
  value,
  children,
  className,
  disabled = false,
}: {
  value: string
  children: React.ReactNode
  className?: string
  disabled?: boolean
}) {
  const ctx = React.useContext(SelectContext)
  const isSelected = ctx?.value === value

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (disabled) return
        ctx?.setOpen(false)
        if (value !== ctx?.value) {
          ctx?.onValueChange?.(value)
        }
      }}
      className={cn(
        'relative flex w-full cursor-pointer select-none items-center rounded-[8px] py-1.5 ps-2.5 pe-7 text-xs text-start text-popover-foreground outline-none transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50',
        isSelected && 'font-semibold bg-accent text-accent-foreground',
        className,
      )}
    >
      <span className="truncate flex-1">{children}</span>
      {isSelected && (
        <span className="absolute end-2 flex h-3.5 w-3.5 items-center justify-center text-primary-text">
          <Check className="h-3.5 w-3.5" />
        </span>
      )}
    </button>
  )
}
