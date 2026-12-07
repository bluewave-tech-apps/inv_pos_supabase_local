import * as React from 'react'
import { Check, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface CheckboxProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> {
  checked?: boolean | 'indeterminate'
  onCheckedChange?: (checked: boolean) => void
}

const Checkbox = React.forwardRef<HTMLButtonElement, CheckboxProps>(
  ({ className, checked = false, onCheckedChange, disabled = false, ...props }, ref) => {
    const isIndeterminate = checked === 'indeterminate'
    const isChecked = checked === true

    return (
      <button
        ref={ref}
        type="button"
        role="checkbox"
        aria-checked={isIndeterminate ? 'mixed' : isChecked}
        data-state={isIndeterminate ? 'indeterminate' : isChecked ? 'checked' : 'unchecked'}
        disabled={disabled}
        onClick={() => onCheckedChange?.(!isChecked)}
        className={cn(
          'peer inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border border-input bg-card text-primary-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
          (isChecked || isIndeterminate) &&
            'border-primary bg-primary text-primary-foreground',
          className,
        )}
        {...props}
      >
        {isIndeterminate ? (
          <Minus className="h-3 w-3 stroke-[2.75]" />
        ) : isChecked ? (
          <Check className="h-3 w-3 stroke-[2.75]" />
        ) : null}
      </button>
    )
  },
)
Checkbox.displayName = 'Checkbox'

export { Checkbox }
