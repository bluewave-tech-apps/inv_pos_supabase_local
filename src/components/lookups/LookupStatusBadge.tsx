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
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors',
        isActive
          ? 'bg-[var(--status-emerald-bg)] text-[var(--status-emerald-text)] border-[var(--status-emerald-border)]'
          : 'bg-[var(--status-slate-bg)] text-[var(--status-slate-text)] border-[var(--status-slate-border)]',
        className
      )}
    >
      {showIcon && (
        isActive ? (
          <CheckCircle2 className="h-3 w-3 text-[var(--status-emerald-text)] shrink-0" />
        ) : (
          <XCircle className="h-3 w-3 text-[var(--status-slate-text)] shrink-0" />
        )
      )}
      <span>{isActive ? activeLabel : inactiveLabel}</span>
    </span>
  )
}

