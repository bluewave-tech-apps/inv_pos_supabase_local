import React from 'react'
import { useTranslation } from 'react-i18next'
import {
  FileEdit,
  Clock,
  CheckCircle2,
  PauseCircle,
  Archive,
  XCircle,
} from 'lucide-react'
import type { ProductStatus } from '../types/products.types'

interface ProductLifecycleBadgeProps {
  status: ProductStatus
  showIcon?: boolean
  className?: string
}

const statusConfig: Record<
  ProductStatus,
  { className: string; icon: React.ElementType }
> = {
  DRAFT: {
    className: 'bg-slate-500/10 text-muted-foreground border-slate-500/20',
    icon: FileEdit,
  },
  PENDING_APPROVAL: {
    className: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
    icon: Clock,
  },
  ACTIVE: {
    className: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
    icon: CheckCircle2,
  },
  INACTIVE: {
    className: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
    icon: PauseCircle,
  },
  ARCHIVED: {
    className: 'bg-rose-500/10 text-rose-500 border-rose-500/20',
    icon: Archive,
  },
  REJECTED: {
    className: 'bg-red-500/10 text-red-500 border-red-500/20',
    icon: XCircle,
  },
}

export function ProductLifecycleBadge({
  status,
  showIcon = true,
  className = '',
}: ProductLifecycleBadgeProps) {
  const { t } = useTranslation()
  const config = statusConfig[status] || statusConfig.DRAFT
  const Icon = config.icon

  return (
    <span
      title={t(`products.lifecycleDescriptions.${status}`, {
        defaultValue: status,
      })}
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider border ${config.className} ${className}`}
    >
      {showIcon && <Icon className="h-3.5 w-3.5" />}
      {t(`products.statusCodes.${status}`, { defaultValue: status })}
    </span>
  )
}

