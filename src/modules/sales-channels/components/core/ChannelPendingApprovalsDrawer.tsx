import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Clock, ShieldCheck, XCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type { SalesChannelApprovalRequestDto } from '../../types/sales-channels.types'

interface ChannelPendingApprovalsDrawerProps {
  open: boolean
  requests: SalesChannelApprovalRequestDto[]
  isLoading: boolean
  isDeciding: boolean
  error?: string | null
  onClose: () => void
  onDecide: (
    approvalRequestId: string,
    decision: 'APPROVED' | 'REJECTED',
    notes?: string
  ) => Promise<void>
}

export function ChannelPendingApprovalsDrawer({
  open,
  requests,
  isLoading,
  isDeciding,
  error,
  onClose,
  onDecide,
}: ChannelPendingApprovalsDrawerProps) {
  const { t, i18n } = useTranslation('sales-channels')
  const dateLocale = i18n.language?.startsWith('ar') ? 'ar-EG' : 'en-US'
  const [notesById, setNotesById] = useState<Record<string, string>>({})

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-amber-500" />
            {t('core.approvals.title')}
          </DialogTitle>
          <DialogDescription>
            {t('core.approvals.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {error && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
              {error}
            </div>
          )}

          {isLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              {t('core.approvals.loading')}
            </div>
          ) : requests.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              {t('emptyStates.noApprovals')}
            </div>
          ) : (
            requests.map((req) => (
              <div
                key={req.id}
                className="rounded-lg border border-border p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="font-mono text-xs">
                      {t(`approvalOperations.${req.operationType}`, {
                        defaultValue: req.operationType,
                      })}
                    </Badge>
                    <span className="font-medium text-sm">
                      {req.salesChannelCode ?? req.salesChannelId}
                    </span>
                  </div>
                  <Badge variant="secondary" className="gap-1 text-xs">
                    <Clock className="h-3 w-3" />
                    {t(`approvalStatuses.${req.status}`, {
                      defaultValue: req.status,
                    })}
                  </Badge>
                </div>

                <div className="text-xs text-muted-foreground space-y-1">
                  <div>
                    {t('core.approvals.requestedBy')}{' '}
                    <span className="font-medium text-foreground">
                      {req.requestedByName ?? req.requestedByEmployeeId}
                    </span>{' '}
                    • {new Date(req.requestedAt).toLocaleString(dateLocale)}
                  </div>
                  <div>{t('core.approvals.reason', { reason: req.reason })}</div>
                </div>

                {req.status === 'PENDING' && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <Input
                      value={notesById[req.id] ?? ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder={t('core.approvals.notesPlaceholder')}
                      className="h-8 text-xs flex-1"
                    />
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        className="h-8 text-xs gap-1"
                        disabled={isDeciding}
                        onClick={() =>
                          onDecide(req.id, 'APPROVED', notesById[req.id])
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t('actions.approve')}
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="h-8 text-xs gap-1"
                        disabled={isDeciding}
                        onClick={() =>
                          onDecide(req.id, 'REJECTED', notesById[req.id])
                        }
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        {t('actions.reject')}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

