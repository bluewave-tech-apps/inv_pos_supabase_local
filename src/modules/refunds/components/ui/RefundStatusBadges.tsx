import React from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import type {
  RefundInventoryStatus,
  RefundPaymentStatus,
  RefundStatus,
  RefundType,
} from '../../types/refund.types'

const WORKFLOW_TONES: Record<RefundStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  REQUESTED: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  PENDING_APPROVAL: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  APPROVED: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300',
  REJECTED: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
  RECEIVED: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300',
  INSPECTION_PENDING: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  INSPECTED: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300',
  PROCESSING: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  PARTIALLY_COMPLETED: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300',
  COMPLETED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  CANCELLED: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400',
  CLOSED: 'bg-slate-200 text-slate-800 dark:bg-slate-900 dark:text-slate-400',
}

const PAYMENT_TONES: Record<RefundPaymentStatus, string> = {
  NOT_STARTED: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  PENDING: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  PROCESSING: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300',
  PARTIALLY_REFUNDED: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300',
  REFUNDED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  FAILED: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300',
  CANCELLED: 'bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
}

const INVENTORY_TONES: Record<RefundInventoryStatus, string> = {
  NOT_RECEIVED: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  RECEIVED: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300',
  INSPECTION_PENDING: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  DISPOSITION_PENDING: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300',
  PARTIALLY_PROCESSED: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300',
  PROCESSED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
}

export function RefundWorkflowStatusBadge({ status }: { status: RefundStatus }) {
  const { t } = useTranslation('refunds')
  return (
    <Badge variant="outline" className={`border-0 font-medium ${WORKFLOW_TONES[status] ?? ''}`}>
      {t(`statuses.${status}`, status)}
    </Badge>
  )
}

export function RefundPaymentStatusBadge({ status }: { status: RefundPaymentStatus }) {
  const { t } = useTranslation('refunds')
  return (
    <Badge variant="outline" className={`border-0 font-medium ${PAYMENT_TONES[status] ?? ''}`}>
      {t(`paymentStatuses.${status}`, status)}
    </Badge>
  )
}

export function RefundInventoryStatusBadge({ status }: { status: RefundInventoryStatus }) {
  const { t } = useTranslation('refunds')
  return (
    <Badge variant="outline" className={`border-0 font-medium ${INVENTORY_TONES[status] ?? ''}`}>
      {t(`inventoryStatuses.${status}`, status)}
    </Badge>
  )
}

export function RefundTypeBadge({ refundType }: { refundType: RefundType }) {
  const { t } = useTranslation('refunds')
  return (
    <Badge variant="secondary" className="font-normal">
      {t(`types.${refundType}`, refundType)}
    </Badge>
  )
}
