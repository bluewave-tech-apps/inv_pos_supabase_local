import React from 'react'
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
  { label: string; description: string; className: string; icon: React.ElementType }
> = {
  DRAFT: {
    label: 'Draft',
    description: 'Master metadata can be edited freely. Cannot be purchased or sold.',
    className: 'bg-slate-500/10 text-muted-foreground border-slate-500/20',
    icon: FileEdit,
  },
  PENDING_APPROVAL: {
    label: 'Pending Approval',
    description: 'Submitted for formal governance review. Master record is locked for modifications.',
    className: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
    icon: Clock,
  },
  ACTIVE: {
    label: 'Active',
    description: 'Approved and operational. Available for procurement, receiving, and POS checkouts.',
    className: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
    icon: CheckCircle2,
  },
  INACTIVE: {
    label: 'Inactive',
    description: 'Temporarily discontinued or off-season. Blocked on new purchase and sales orders.',
    className: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
    icon: PauseCircle,
  },
  ARCHIVED: {
    label: 'Archived',
    description: 'Permanently retired. Retained for historical ledger records only.',
    className: 'bg-rose-500/10 text-rose-500 border-rose-500/20',
    icon: Archive,
  },
  REJECTED: {
    label: 'Rejected',
    description: 'Governance review denied with feedback. Return to author for adjustments.',
    className: 'bg-red-500/10 text-red-500 border-red-500/20',
    icon: XCircle,
  },
}

export function ProductLifecycleBadge({
  status,
  showIcon = true,
  className = '',
}: ProductLifecycleBadgeProps) {
  const config = statusConfig[status] || statusConfig.DRAFT
  const Icon = config.icon

  return (
    <span
      title={config.description}
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider border ${config.className} ${className}`}
    >
      {showIcon && <Icon className="h-3.5 w-3.5" />}
      {config.label}
    </span>
  )
}

