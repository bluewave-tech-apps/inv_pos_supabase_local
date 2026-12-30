import { Bell, Check, CheckCheck, ExternalLink, Loader2 } from 'lucide-react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { useLanguage } from '@/lib/i18n/useLanguage'
import {
  useAcknowledgeNotification,
  useDashboardQuery,
  useMarkNotificationRead,
} from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type {
  DashboardAuthorizationMetadata,
  DashboardNotificationDTO,
} from '../../types/dashboard.types'

export function NotificationDetailDrawer({
  notificationId,
  onClose,
  authMeta,
}: {
  notificationId: string | null
  onClose: () => void
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()
  const { navigateToTarget } = useDashboardFilterStore()
  const canRead = authMeta.permissions['dashboard.notifications.read']
  const canAck = authMeta.permissions['dashboard.notifications.acknowledge']

  const detailQ = useDashboardQuery<DashboardNotificationDTO>(
    ['dashboard', 'notifications', 'detail', notificationId],
    `/api/dashboard/notifications/${notificationId ?? ''}`,
    undefined,
    Boolean(notificationId),
    { keepPrevious: false },
  )

  const markRead = useMarkNotificationRead()
  const ackMut = useAcknowledgeNotification()

  const n = detailQ.data?.data

  return (
    <Sheet open={Boolean(notificationId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side={isRtl ? 'left' : 'right'} className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary-text" />
            {n
              ? isRtl
                ? n.title_ar
                : n.title_en
              : isRtl
                ? 'تفاصيل الإشعار'
                : 'Notification Details'}
          </SheetTitle>
          <SheetDescription>
            {n
              ? `${n.event_type} • ${n.entity_type} #${n.entity_id}`
              : isRtl
                ? 'عرض حالة القراءة والتأكيد والإجراء المرتبط'
                : 'Read status, acknowledgement audit, and linked operational resource'}
          </SheetDescription>
        </SheetHeader>

        {detailQ.isLoading ? (
          <div role="status" aria-live="polite" className="mt-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none text-primary-text" aria-hidden="true" />
            <span>{isRtl ? 'جارٍ التحميل...' : 'Loading notification...'}</span>
          </div>
        ) : detailQ.isError || !n ? (
          <div role="alert" className="mt-6 rounded-lg border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-4 text-xs text-[var(--status-rose-text)]">
            {detailQ.error?.message ??
              (isRtl ? 'تعذر تحميل تفاصيل الإشعار.' : 'Failed to load notification details.')}
          </div>
        ) : (
          <div className="mt-6 space-y-5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <AirtableBadge
                variant={
                  n.severity === 'CRITICAL'
                    ? 'rose'
                    : n.severity === 'HIGH' || n.severity === 'WARNING'
                      ? 'amber'
                      : 'blue'
                }
                dot
              >
                {n.severity}
              </AirtableBadge>
              <AirtableBadge variant={n.is_read ? 'slate' : 'teal'}>
                {n.is_read ? (isRtl ? 'مقروء' : 'Read') : isRtl ? 'غير مقروء' : 'Unread'}
              </AirtableBadge>
              {n.acknowledged_at && (
                <AirtableBadge variant="emerald">
                  {isRtl ? 'تم التأكيد' : 'Acknowledged'}
                </AirtableBadge>
              )}
            </div>

            <div className="rounded-lg border border-border bg-card/60 p-4 leading-relaxed text-foreground">
              {isRtl ? n.body_ar : n.body_en}
            </div>

            <div className="space-y-1.5 rounded-lg border border-border bg-background/50 p-3 text-[11px] text-muted-foreground">
              <div>
                <span className="font-medium text-foreground">
                  {isRtl ? 'وقت الإنشاء: ' : 'Created: '}
                </span>
                <span className="font-mono">{new Date(n.created_at).toLocaleString()}</span>
              </div>
              {n.read_at && (
                <div>
                  <span className="font-medium text-foreground">
                    {isRtl ? 'وقت القراءة: ' : 'Read at: '}
                  </span>
                  <span className="font-mono">{new Date(n.read_at).toLocaleString()}</span>
                </div>
              )}
              {n.acknowledged_at && (
                <div>
                  <span className="font-medium text-foreground">
                    {isRtl ? 'وقت التأكيد: ' : 'Acknowledged at: '}
                  </span>
                  <span className="font-mono">{new Date(n.acknowledged_at).toLocaleString()}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canRead && !n.is_read && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={markRead.isPending}
                  onClick={() => markRead.mutate(n.id)}
                  className="gap-1.5"
                >
                  <Check className="h-3.5 w-3.5" />
                  {isRtl ? 'تحديد كمقروء' : 'Mark Read'}
                </Button>
              )}
              {canAck && !n.acknowledged_at && (
                <Button
                  size="sm"
                  disabled={ackMut.isPending}
                  onClick={() => ackMut.mutate(n.id)}
                  className="gap-1.5"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  {isRtl ? 'تأكيد الاستلام' : 'Acknowledge'}
                </Button>
              )}
              {n.action_url && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (!n.action_url) return
                    navigateToTarget(n.action_url, {
                      is_unrestricted: authMeta.scope.is_unrestricted,
                      allowed_branch_ids: authMeta.scope.allowed_branch_ids,
                      allowed_warehouse_ids:
                        authMeta.scope.allowed_warehouse_ids,
                    })
                    onClose()
                  }}
                  className="gap-1.5"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  {isRtl ? 'فتح القسم المرتبط' : 'Open Target'}
                </Button>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
