import React from 'react'
import { CheckCircle2, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface LookupStatusBadgeProps {
  isActive: boolean
  activeLabel?: string
  inactiveLabel?: string
  className?: string
  showIcon?: boolean
}

export function LookupStatusBadge({
  isActive,
  activeLabel = 'Active',
  inactiveLabel = 'Inactive',
  className,
  showIcon = true,
}: LookupStatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium tracking-wide border transition-colors',
        isActive
          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
          : 'bg-slate-200/60 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700',
        className
      )}
    >
      {showIcon && (
        isActive ? (
          <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
        ) : (
          <XCircle className="h-3 w-3 text-slate-500 dark:text-slate-400 shrink-0" />
        )
      )}
      <span>{isActive ? activeLabel : inactiveLabel}</span>
    </span>
  )
}

