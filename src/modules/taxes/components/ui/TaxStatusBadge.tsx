import React from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'

export function TaxStatusBadge({
  isActive,
  approvalStatus,
}: {
  isActive?: boolean
  approvalStatus?: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'REVOKED'
}) {
  const { t } = useTranslation('taxes')

  if (approvalStatus) {
    const styleMap: Record<string, string> = {
      APPROVED: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300',
      PENDING_APPROVAL: 'bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300',
      DRAFT: 'bg-slate-500/15 text-slate-700 border-slate-500/30 dark:text-slate-300',
      REJECTED: 'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300',
      REVOKED: 'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300',
    }
    return (
      <Badge variant="outline" className={styleMap[approvalStatus] ?? ''}>
        {t(`status.${approvalStatus}`, approvalStatus)}
      </Badge>
    )
  }

  return (
    <Badge
      variant="outline"
      className={
        isActive
          ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300'
          : 'bg-slate-500/15 text-slate-600 border-slate-500/30 dark:text-slate-400'
      }
    >
      {isActive ? t('status.active', 'Active') : t('status.inactive', 'Inactive')}
    </Badge>
  )
}
