import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  History,
  CheckCircle2,
  XCircle,
  Send,
  Play,
  Pause,
  Archive,
  User,
  Clock,
  MessageSquare,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getApprovalHistoryServerFn } from '../api/products.server'
import { formatLocaleDateTime } from '@/lib/i18n/format'
import type { ProductApprovalHistoryDto, ApprovalActionType } from '../types/products.types'

interface ProductApprovalHistoryDrawerProps {
  productId: string
  isOpen: boolean
  onClose: () => void
}

const actionIcons: Record<ApprovalActionType, React.ElementType> = {
  SUBMIT: Send,
  APPROVE: CheckCircle2,
  REJECT: XCircle,
  ACTIVATE: Play,
  DEACTIVATE: Pause,
  ARCHIVE: Archive,
}

const actionColors: Record<ApprovalActionType, string> = {
  SUBMIT: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
  APPROVE: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  REJECT: 'bg-red-500/10 text-red-500 border-red-500/20',
  ACTIVATE: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
  DEACTIVATE: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
  ARCHIVE: 'bg-rose-500/10 text-rose-500 border-rose-500/20',
}

export function ProductApprovalHistoryDrawer({
  productId,
  isOpen,
  onClose,
}: ProductApprovalHistoryDrawerProps) {
  const { t, i18n } = useTranslation()
  const [history, setHistory] = useState<ProductApprovalHistoryDto[]>([])
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    if (isOpen && productId) {
      setIsLoading(true)
      getApprovalHistoryServerFn({ data: productId })
        .then((data) => setHistory(data))
        .catch((err) => console.error('Failed to load approval history:', err))
        .finally(() => setIsLoading(false))
    }
  }, [isOpen, productId])

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-primary" />
            {t('products.approvalHistory.title')}
          </DialogTitle>
        </DialogHeader>

        <div className="py-2 space-y-4">
          {isLoading ? (
            <div className="py-12 text-center text-muted-foreground text-sm">
              {t('products.approvalHistory.loading')}
            </div>
          ) : history.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground text-sm">
              {t('products.approvalHistory.empty')}
            </div>
          ) : (
            <div className="relative border-s-2 border-border/60 ms-4 ps-6 space-y-6">
              {history.map((item) => {
                const Icon = actionIcons[item.action] || History
                const colorClass = actionColors[item.action] || 'bg-muted text-muted-foreground'

                return (
                  <div key={item.id} className="relative group">
                    {/* Timeline dot */}
                    <div
                      className={`absolute -start-[35px] top-1 h-6 w-6 rounded-full border flex items-center justify-center ${colorClass}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </div>

                    <div className="space-y-1 bg-card border rounded-lg p-3.5 shadow-sm">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-bold uppercase tracking-wider">
                          {t(`products.approvalHistory.actions.${item.action}`, {
                            defaultValue: item.action,
                          })}
                        </span>
                        <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          {formatLocaleDateTime(item.createdAt, i18n.language)}
                        </div>
                      </div>

                      <div className="text-xs text-muted-foreground flex items-center gap-2">
                        <span className="font-mono bg-muted px-1.5 py-0.5 rounded">
                          {t(`products.statusCodes.${item.fromStatus}`, {
                            defaultValue: item.fromStatus,
                          })}
                        </span>
                        <span className="inline-block rtl:rotate-180">→</span>
                        <span className="font-mono bg-muted px-1.5 py-0.5 rounded font-semibold text-foreground">
                          {t(`products.statusCodes.${item.toStatus}`, {
                            defaultValue: item.toStatus,
                          })}
                        </span>
                      </div>

                      {item.comments && (
                        <div className="text-xs text-foreground/90 bg-muted/40 p-2 rounded border mt-2 flex items-start gap-1.5">
                          <MessageSquare className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                          <span className="whitespace-pre-wrap">{item.comments}</span>
                        </div>
                      )}

                      <div className="text-[11px] text-muted-foreground pt-1 flex items-center gap-1">
                        <User className="h-3 w-3" />
                        <span>
                          {t('products.approvalHistory.actorLabel', {
                            name:
                              item.performedByEmployeeName ||
                              t('products.approvalHistory.authorizedUserFallback'),
                          })}
                        </span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

