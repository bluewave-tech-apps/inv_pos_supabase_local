import React from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import type { SalesChannelStatus } from '../../types/sales-channels.types'

const STATUS_STYLE: Record<SalesChannelStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  INACTIVE: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  SUSPENDED: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  ARCHIVED: 'bg-zinc-100 text-zinc-600 border-zinc-300 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-700',
}

export function SalesChannelStatusBadge({ status }: { status: SalesChannelStatus }) {
  const { t } = useTranslation('sales-channels')
  return (
    <Badge
      variant="outline"
      className={STATUS_STYLE[status] ?? STATUS_STYLE.DRAFT}
    >
      {t(`statuses.${status}`, { defaultValue: status })}
    </Badge>
  )
}

