import React from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30',
  SCHEDULED: 'bg-sky-500/15 text-sky-700 border-sky-500/30',
  APPROVED: 'bg-teal-500/15 text-teal-700 border-teal-500/30',
  PENDING_APPROVAL: 'bg-amber-500/15 text-amber-700 border-amber-500/30',
  DRAFT: 'bg-slate-500/15 text-slate-700 border-slate-500/30',
  PAUSED: 'bg-orange-500/15 text-orange-700 border-orange-500/30',
  REJECTED: 'bg-rose-500/15 text-rose-700 border-rose-500/30',
  EXPIRED: 'bg-zinc-500/15 text-zinc-600 border-zinc-500/30',
  ARCHIVED: 'bg-neutral-500/10 text-neutral-500 border-neutral-400/30',
}

export function PromotionStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation('promotions')
  return (
    <Badge
      variant="outline"
      className={STATUS_STYLE[status] ?? 'bg-muted text-muted-foreground'}
    >
      {t(`status.${status}`, { defaultValue: status.replace(/_/g, ' ') })}
    </Badge>
  )
}

