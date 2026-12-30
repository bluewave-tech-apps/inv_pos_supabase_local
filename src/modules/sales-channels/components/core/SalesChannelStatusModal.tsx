import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { SalesChannelDto } from '../../types/sales-channels.types'

interface SalesChannelStatusModalProps {
  open: boolean
  channel: SalesChannelDto | null
  action: 'activate' | 'deactivate' | 'suspend' | 'delete' | null
  isPending: boolean
  error?: string | null
  onClose: () => void
  onConfirm: (reason: string) => Promise<void>
}

export function SalesChannelStatusModal({
  open,
  channel,
  action,
  isPending,
  error,
  onClose,
  onConfirm,
}: SalesChannelStatusModalProps) {
  const { t } = useTranslation('sales-channels')
  const [reason, setReason] = useState('')

  if (!channel || !action) return null

  const titleMap = {
    activate: t('core.statusModal.titles.activate', { code: channel.code }),
    deactivate: t('core.statusModal.titles.deactivate', { code: channel.code }),
    suspend: t('core.statusModal.titles.suspend', { code: channel.code }),
    delete: t('core.statusModal.titles.delete', { code: channel.code }),
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-500" />
            {titleMap[action]}
          </DialogTitle>
          <DialogDescription>
            {action === 'delete'
              ? t('core.statusModal.descriptions.delete')
              : action === 'activate'
                ? t('core.statusModal.descriptions.activate')
                : t('core.statusModal.descriptions.deactivate')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          {error && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="lifecycle-reason">{t('core.statusModal.reasonLabel')}</Label>
            <Textarea
              id="lifecycle-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('core.statusModal.reasonPlaceholder')}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            {t('core.actions.cancel')}
          </Button>
          <Button
            variant={action === 'delete' || action === 'suspend' ? 'destructive' : 'default'}
            disabled={isPending || reason.trim().length < 3}
            onClick={async () => {
              await onConfirm(reason.trim())
              setReason('')
            }}
          >
            {isPending ? t('core.statusModal.processing') : t('core.statusModal.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

