import React from 'react'
import { cn } from '@/lib/utils'

export type StatusColorVariant =
  | 'blue'
  | 'teal'
  | 'purple'
  | 'amber'
  | 'rose'
  | 'emerald'
  | 'slate'

export interface StatusBadgeProps {
  children: React.ReactNode
  variant?: StatusColorVariant
  dot?: boolean
  className?: string
  onClick?: () => void
}

const variantStyles: Record<
  StatusColorVariant,
  { container: string; dotColor: string }
> = {
  blue: {
    container:
      'bg-[var(--status-blue-bg)] border-[var(--status-blue-border)] text-[var(--status-blue-text)]',
    dotColor: 'bg-[var(--status-blue-dot)]',
  },
  teal: {
    container:
      'bg-[var(--status-teal-bg)] border-[var(--status-teal-border)] text-[var(--status-teal-text)]',
    dotColor: 'bg-[var(--status-teal-dot)]',
  },
  purple: {
    container:
      'bg-[var(--status-purple-bg)] border-[var(--status-purple-border)] text-[var(--status-purple-text)]',
    dotColor: 'bg-[var(--status-purple-dot)]',
  },
  amber: {
    container:
      'bg-[var(--status-amber-bg)] border-[var(--status-amber-border)] text-[var(--status-amber-text)]',
    dotColor: 'bg-[var(--status-amber-dot)]',
  },
  rose: {
    container:
      'bg-[var(--status-rose-bg)] border-[var(--status-rose-border)] text-[var(--status-rose-text)]',
    dotColor: 'bg-[var(--status-rose-dot)]',
  },
  emerald: {
    container:
      'bg-[var(--status-emerald-bg)] border-[var(--status-emerald-border)] text-[var(--status-emerald-text)]',
    dotColor: 'bg-[var(--status-emerald-dot)]',
  },
  slate: {
    container:
      'bg-[var(--status-slate-bg)] border-[var(--status-slate-border)] text-[var(--status-slate-text)]',
    dotColor: 'bg-[var(--status-slate-dot)]',
  },
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  children,
  variant = 'slate',
  dot = true,
  className,
  onClick,
}) => {
  const styles = variantStyles[variant]
  const baseClassName = cn(
    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors',
    styles.container,
    onClick &&
      'min-h-6 cursor-pointer hover:opacity-85 active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
    className,
  )

  const content = (
    <>
      {dot && (
        <span
          aria-hidden="true"
          className={cn('h-1.5 w-1.5 rounded-full shrink-0', styles.dotColor)}
        />
      )}
      <span>{children}</span>
    </>
  )

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClassName}>
        {content}
      </button>
    )
  }

  return <span className={baseClassName}>{content}</span>
}

export default StatusBadge
