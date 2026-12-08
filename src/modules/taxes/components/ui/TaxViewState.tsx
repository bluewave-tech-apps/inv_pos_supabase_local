import React from 'react'
import { AlertCircle, Inbox, Loader2, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function TaxLoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-2">
      <Loader2 className="h-6 w-6 animate-spin" />
      <p className="text-sm">{label}</p>
    </div>
  )
}

export function TaxEmptyState({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center border border-dashed rounded-xl bg-muted/20 gap-2">
      <Inbox className="h-8 w-8 text-muted-foreground" />
      <h3 className="text-sm font-medium">{title}</h3>
      {description && <p className="text-xs text-muted-foreground max-w-md">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function TaxErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="flex flex-col items-center justify-center py-10 px-4 text-center border border-destructive/30 rounded-xl bg-destructive/5 gap-2">
      <AlertCircle className="h-7 w-7 text-destructive" />
      <p className="text-sm text-destructive font-medium">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  )
}

export function TaxUnauthorizedState({ message = 'You do not have permission to access this view.' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center border border-amber-500/30 rounded-xl bg-amber-500/5 gap-2">
      <ShieldAlert className="h-8 w-8 text-amber-500" />
      <p className="text-sm font-medium">{message}</p>
    </div>
  )
}
