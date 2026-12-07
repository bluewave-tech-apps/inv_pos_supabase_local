import React from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

export function PosRouteErrorFallback({
  error,
  reset,
}: {
  error: Error
  reset?: () => void
}) {
  const { t } = useTranslation('pos')
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center rounded-[18px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-6 text-center">
      <AlertTriangle className="mb-3 h-10 w-10 text-[var(--status-rose-text)]" />
      <h2 className="text-lg font-semibold text-foreground">{t('errorBoundary.title')}</h2>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        {error?.message || t('errorBoundary.defaultMessage')}
      </p>
      {reset && (
        <Button variant="outline" size="sm" className="mt-4" onClick={reset}>
          <RotateCcw className="me-2 h-4 w-4" />
          {t('errorBoundary.retry')}
        </Button>
      )}
    </div>
  )
}

export class PosErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <PosRouteErrorFallback
          error={this.state.error}
          reset={() => this.setState({ error: null })}
        />
      )
    }
    return this.props.children
  }
}

const STATUS_STYLE_MAP: Record<string, string> = {
  ACTIVE: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
  OPEN: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
  APPROVED: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
  SYNCED: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
  RESOLVED: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
  RECONCILED: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
  COMPLETED: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400',
  DRAFT: 'border-slate-500/40 bg-slate-500/15 text-foreground/85',
  REGISTERED: 'border-slate-500/40 bg-slate-500/15 text-foreground/85',
  CLOSED: 'border-slate-500/40 bg-slate-500/15 text-foreground/85',
  ENDED: 'border-slate-500/40 bg-slate-500/15 text-foreground/85',
  INACTIVE: 'border-zinc-500/40 bg-zinc-500/15 text-zinc-400',
  MAINTENANCE: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  PENDING: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  CLOSING: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  SUSPENDED_CART: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  PENDING_VARIANCE_APPROVAL: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  HANDED_OVER: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  RESUMED: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  SYNCING: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  SUSPENDED: 'border-rose-500/40 bg-rose-500/15 text-rose-400',
  DECOMMISSIONED: 'border-rose-600/40 bg-rose-600/15 text-rose-400',
  REVOKED: 'border-rose-500/40 bg-rose-500/15 text-rose-400',
  REJECTED: 'border-rose-500/40 bg-rose-500/15 text-rose-400',
  CONFLICT: 'border-rose-500/40 bg-rose-500/15 text-rose-400',
  FAILED: 'border-rose-500/40 bg-rose-500/15 text-rose-400',
  FORCE_CLOSED: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
  FORCE_ENDED: 'border-orange-500/40 bg-orange-500/15 text-orange-300',
}

export function PosStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation('pos')
  const cls =
    STATUS_STYLE_MAP[status] ?? 'border-slate-500/30 bg-slate-500/10 text-foreground/85'
  const label = t(`errorBoundary.statuses.${status}`, {
    defaultValue: status.replace(/_/g, ' '),
  })
  return (
    <Badge variant="outline" className={`font-medium ${cls}`}>
      {label}
    </Badge>
  )
}

