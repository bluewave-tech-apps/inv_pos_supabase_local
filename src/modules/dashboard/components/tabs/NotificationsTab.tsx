import { useState } from 'react'
import { Bell, Check, CheckCheck, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { MetricCard } from '@/components/design-system/MetricCard'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { useLanguage } from '@/lib/i18n/useLanguage'
import {
  useAcknowledgeNotification,
  useDashboardQuery,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type { DashboardAuthorizationMetadata } from '../../types/dashboard.types'
import { DashboardDeniedCard, DashboardEmptyState } from '../DashboardEmptyOrDenied'

type NotifSubView = 'all' | 'unread' | 'critical'

export function NotificationsTab({
  authMeta,
}: {
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()
  const { branchId, page, pageSize } = useDashboardFilterStore()
  const [subView, setSubView] = useState<NotifSubView>('all')

  const canView = authMeta.permissions['dashboard.notifications.view']
  const canRead = authMeta.permissions['dashboard.notifications.read']
  const canAck = authMeta.permissions['dashboard.notifications.acknowledge']

  const filters = {
    branch_id: branchId || undefined,
    page,
    page_size: pageSize,
  }

  const summaryQ = useDashboardQuery<Record<string, any>>(
    ['dashboard', 'notifications', 'summary'],
    '/api/dashboard/notifications/summary',
    filters,
    canView,
  )

  const path =
    subView === 'unread'
      ? '/api/dashboard/notifications/unread'
      : subView === 'critical'
        ? '/api/dashboard/notifications/critical'
        : '/api/dashboard/notifications'

  const listQ = useDashboardQuery<{ items?: Array<Record<string, any>> }>(
    ['dashboard', 'notifications', subView],
    path,
    filters,
    canView,
  )

  const markRead = useMarkNotificationRead()
  const ackMut = useAcknowledgeNotification()
  const markAllRead = useMarkAllNotificationsRead()

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.notifications.view" />
  }

  const s = summaryQ.data?.data ?? {}
  const items = listQ.data?.data?.items ?? []

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          label={isRtl ? 'إجمالي الإشعارات' : 'Total Notifications'}
          value={Number(s.total_count ?? 0)}
          icon={<Bell className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'غير مقروء' : 'Unread'}
          value={Number(s.unread_count ?? 0)}
          icon={<Check className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'حرج غير مقروء' : 'Critical Unread'}
          value={Number(s.critical_unread_count ?? 0)}
          icon={<ShieldAlert className="h-4 w-4" />}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={subView === 'all' ? 'default' : 'outline'} onClick={() => setSubView('all')}>
            {isRtl ? 'الكل' : 'All'}
          </Button>
          <Button size="sm" variant={subView === 'unread' ? 'default' : 'outline'} onClick={() => setSubView('unread')}>
            {isRtl ? 'غير مقروء' : 'Unread'}
          </Button>
          <Button size="sm" variant={subView === 'critical' ? 'default' : 'outline'} onClick={() => setSubView('critical')}>
            {isRtl ? 'الحرجة' : 'Critical'}
          </Button>
        </div>

        {canRead && (
          <Button
            size="sm"
            variant="outline"
            disabled={markAllRead.isPending}
            onClick={async () => {
              await markAllRead.mutateAsync()
              toast.success(isRtl ? 'تم تحديد الكل كمقروء' : 'All notifications marked read')
            }}
            className="gap-1.5"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            {isRtl ? 'تحديد الكل كمقروء' : 'Mark All Read'}
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <DashboardEmptyState
          labelEn="You are all caught up — no matching notifications."
          labelAr="لا توجد إشعارات مطابقة حالياً."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => {
            const id = String(n.id)
            const isRead = Boolean(n.is_read)
            const isAck = Boolean(n.acknowledged_at)
            return (
              <div
                key={id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-card p-3.5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <AirtableBadge
                      variant={
                        n.severity === 'CRITICAL'
                          ? 'rose'
                          : n.severity === 'WARNING'
                            ? 'amber'
                            : 'blue'
                      }
                      dot
                    >
                      {String(n.severity ?? 'INFO')}
                    </AirtableBadge>
                    <span className="text-sm font-medium text-foreground">
                      {String(n.title ?? '')}
                    </span>
                    {!isRead && (
                      <AirtableBadge variant="teal">
                        {isRtl ? 'جديد' : 'Unread'}
                      </AirtableBadge>
                    )}
                    {isAck && (
                      <AirtableBadge variant="emerald">
                        {isRtl ? 'مؤكد' : 'Acknowledged'}
                      </AirtableBadge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{String(n.message ?? '')}</p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {canRead && !isRead && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={markRead.isPending}
                      onClick={() => markRead.mutate(id)}
                      className="h-7 text-xs"
                    >
                      {isRtl ? 'تحديد كمقروء' : 'Mark Read'}
                    </Button>
                  )}
                  {canAck && !isAck && (
                    <Button
                      size="sm"
                      disabled={ackMut.isPending}
                      onClick={() => ackMut.mutate(id)}
                      className="h-7 bg-primary text-xs text-primary-foreground hover:bg-primary-hover"
                    >
                      {isRtl ? 'تأكيد الاستلام' : 'Acknowledge'}
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
