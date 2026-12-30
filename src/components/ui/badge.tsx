import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-primary text-primary-foreground hover:bg-primary-hover',
        secondary: 'border-border bg-secondary text-secondary-foreground hover:bg-secondary/80',
        destructive:
          'border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] text-[var(--status-rose-text)]',
        warning:
          'border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]',
        success:
          'border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] text-[var(--status-emerald-text)]',
        info:
          'border-[var(--status-blue-border)] bg-[var(--status-blue-bg)] text-[var(--status-blue-text)]',
        outline: 'border-border-strong text-foreground bg-card',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
