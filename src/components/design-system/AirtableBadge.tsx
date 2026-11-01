import React from 'react'
import { cn } from '@/lib/utils'

export type AirtableColorVariant =
  | 'blue'
  | 'teal'
  | 'purple'
  | 'amber'
  | 'rose'
  | 'emerald'
  | 'slate'

interface AirtableBadgeProps {
  children: React.ReactNode
  variant?: AirtableColorVariant
  dot?: boolean
  className?: string
  onClick?: () => void
}

const variantStyles: Record<
  AirtableColorVariant,
  { bg: string; text: string; dotColor: string }
> = {
  blue: {
    bg: 'bg-sky-500/15 border-sky-500/30 text-sky-400',
    text: 'text-sky-300',
    dotColor: 'bg-sky-400',
  },
  teal: {
    bg: 'bg-teal-500/15 border-teal-500/30 text-teal-400',
    text: 'text-teal-300',
    dotColor: 'bg-teal-400',
  },
  purple: {
    bg: 'bg-purple-500/15 border-purple-500/30 text-purple-400',
    text: 'text-purple-300',
    dotColor: 'bg-purple-400',
  },
  amber: {
    bg: 'bg-amber-500/15 border-amber-500/30 text-amber-400',
    text: 'text-amber-300',
    dotColor: 'bg-amber-400',
  },
  rose: {
    bg: 'bg-rose-500/15 border-rose-500/30 text-rose-400',
    text: 'text-rose-300',
    dotColor: 'bg-rose-400',
  },
  emerald: {
    bg: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400',
    text: 'text-emerald-300',
    dotColor: 'bg-emerald-400',
  },
  slate: {
    bg: 'bg-slate-500/15 border-slate-500/30 text-slate-400',
    text: 'text-slate-300',
    dotColor: 'bg-slate-400',
  },
}

export const AirtableBadge: React.FC<AirtableBadgeProps> = ({
  children,
  variant = 'slate',
  dot = true,
  className,
  onClick,
}) => {
  const styles = variantStyles[variant]

  return (
    <span
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
        styles.bg,
        onClick && 'cursor-pointer hover:opacity-80',
        className,
      )}
    >
      {dot && (
        <span
          className={cn('h-1.5 w-1.5 rounded-full shrink-0', styles.dotColor)}
        />
      )}
      <span className={styles.text}>{children}</span>
    </span>
  )
}

export default AirtableBadge
