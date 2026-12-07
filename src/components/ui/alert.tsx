import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const alertVariants = cva(
  'relative w-full rounded-[14px] border px-4 py-3 text-xs [&>svg~*]:ps-6 [&>svg]:absolute [&>svg]:start-3.5 [&>svg]:top-3.5 [&>svg]:h-4 [&>svg]:w-4',
  {
    variants: {
      variant: {
        default:
          'border-border bg-surface-subtle text-foreground [&>svg]:text-muted-foreground',
        destructive:
          'border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] text-[var(--status-rose-text)] [&>svg]:text-[var(--status-rose-text)]',
        warning:
          'border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)] [&>svg]:text-[var(--status-amber-text)]',
        success:
          'border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] text-[var(--status-emerald-text)] [&>svg]:text-[var(--status-emerald-text)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

const Alert = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>
>(({ className, variant, ...props }, ref) => (
  <div
    ref={ref}
    role="alert"
    className={cn(alertVariants({ variant }), className)}
    {...props}
  />
))
Alert.displayName = 'Alert'

const AlertTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h5
    ref={ref}
    className={cn('mb-1 font-semibold leading-none tracking-tight', className)}
    {...props}
  />
))
AlertTitle.displayName = 'AlertTitle'

const AlertDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn('text-xs leading-relaxed [&_p]:leading-relaxed', className)}
    {...props}
  />
))
AlertDescription.displayName = 'AlertDescription'

export { Alert, AlertTitle, AlertDescription }
