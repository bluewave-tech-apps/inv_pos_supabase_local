import {
  Bell,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Loader2,
  ShieldAlert,
} from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { toast } from 'sonner'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { MetricCard } from '@/components/design-system/MetricCard'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n/useLanguage'
import {
  extractDashboardRows,
  useAcknowledgeNotification,
  useDashboardQuery,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type {
  DashboardAuthorizationMetadata,
  DashboardNotificationDTO,
  NotificationsSummaryDTO,
} from '../../types/dashboard.types'
import { DashboardDeniedCard, DashboardEmptyState } from '../DashboardEmptyOrDenied'

const NotificationDetailDrawer = lazy(() =>
  import('../drawers/NotificationDetailDrawer').then((m) => ({
    default: m.NotificationDetailDrawer,
  })),
)

type NotifSubView = 'all' | 'unread' | 'critical'

export function NotificationsTab({ authMeta }: { authMeta: DashboardAuthorizationMetadata }) {
  const { isRtl } = useLanguage()
  const { branchId, search, page, pageSize, activeSubView, setActiveSubView, setPage } =
    useDashboardFilterStore()
  const [selectedNotificationId, setSelectedNotificationId] = useState<string | null>(null)

  const canView = authMeta.permissions['dashboard.notifications.view']
  const canRead = authMeta.permissions['dashboard.notifications.read']
  const canAck = authMeta.permissions['dashboard.notifications.acknowledge']

  const subView: NotifSubView =
    activeSubView === 'unread' || activeSubView === 'critical' ? activeSubView : 'all'

  const filters = {
    branch_id: branchId || undefined,
    search: search || undefined,
    page,
    page_size: pageSize,
  }

  const summaryQ = useDashboardQuery<NotificationsSummaryDTO>(
    ['dashboard', 'notifications', 'summary'],
    '/api/dashboard/notifications/summary',
    { branch_id: branchId || undefined },
    canView,
  )

  const path =
    subView === 'unread'
      ? '/api/dashboard/notifications/unread'
      : subView === 'critical'
        ? '/api/dashboard/notifications/critical'
        : '/api/dashboard/notifications'

  const listQ = useDashboardQuery<DashboardNotificationDTO[]>(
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

  const s = summaryQ.data?.data
  const items = extractDashboardRows<DashboardNotificationDTO>(listQ.data?.data)
  const pagination = listQ.data?.pagination

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={isRtl ? 'إجمالي الإشعارات' : 'Total Notifications'}
          value={s ? s.total_accessible.toLocaleString() : '—'}
          icon={<Bell className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'غير مقروء' : 'Unread'}
          value={s ? s.unread_count.toLocaleString() : '—'}
          icon={<Check className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'الحرجة' : 'Critical Alerts'}
          value={s ? s.critical_count.toLocaleString() : '—'}
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'بانتظار التأكيد' : 'Unacknowledged'}
          value={s ? s.unacknowledged_count.toLocaleString() : '—'}
          icon={<CheckCheck className="h-4 w-4" />}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={subView === 'all' ? 'default' : 'outline'}
            onClick={() => setActiveSubView('all')}
          >
            {isRtl ? 'الكل' : 'All'}
          </Button>
          <Button
            size="sm"
            variant={subView === 'unread' ? 'default' : 'outline'}
            onClick={() => setActiveSubView('unread')}
          >
            {isRtl ? 'غير مقروء' : 'Unread'}
          </Button>
          <Button
            size="sm"
            variant={subView === 'critical' ? 'default' : 'outline'}
            onClick={() => setActiveSubView('critical')}
          >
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

      {listQ.isLoading && items.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card py-10 text-xs text-muted-foreground"
        >
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none text-primary-text" aria-hidden="true" />
          <span>{isRtl ? 'جارٍ تحميل الإشعارات...' : 'Loading notifications...'}</span>
        </div>
      ) : items.length === 0 ? (
        <DashboardEmptyState
          labelEn="You are all caught up — no matching notifications."
          labelAr="لا توجد إشعارات مطابقة حالياً."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => {
            const isRead = Boolean(n.is_read)
            const isAck = Boolean(n.acknowledged_at)
            const title = isRtl ? n.title_ar : n.title_en
            const body = isRtl ? n.body_ar : n.body_en

            return (
              <div
                key={n.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-card p-3.5 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center"
              >
                <button
                  type="button"
                  onClick={() => setSelectedNotificationId(n.id)}
                  className="min-w-0 flex-1 cursor-pointer space-y-1 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                >
                  <span className="flex flex-wrap items-center gap-2">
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
                    <span className="text-sm font-medium text-foreground">{title}</span>
                    {!isRead && (
                      <AirtableBadge variant="teal">{isRtl ? 'جديد' : 'Unread'}</AirtableBadge>
                    )}
                    {isAck && (
                      <AirtableBadge variant="emerald">
                        {isRtl ? 'مؤكد' : 'Acknowledged'}
                      </AirtableBadge>
                    )}
                  </span>
                  <span className="block text-xs text-muted-foreground">{body}</span>
                  <span className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-muted-foreground">
                    <span>{n.event_type}</span>
                    <span aria-hidden="true">•</span>
                    <span>{new Date(n.created_at).toLocaleString()}</span>
                  </span>
                </button>

                <div className="flex shrink-0 items-center gap-2">
                  {canRead && !isRead && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={markRead.isPending}
                      onClick={() => markRead.mutate(n.id)}
                      className="h-7 text-xs"
                    >
                      {isRtl ? 'تحديد كمقروء' : 'Mark Read'}
                    </Button>
                  )}
                  {canAck && !isAck && (
                    <Button
                      size="sm"
                      disabled={ackMut.isPending}
                      onClick={() => ackMut.mutate(n.id)}
                      className="h-7 bg-primary text-xs text-primary-foreground hover:bg-primary-hover"
                    >
                      {isRtl ? 'تأكيد الاستلام' : 'Acknowledge'}
                    </Button>
                  )}
                </div>
              </div>
            )
          })}

          {pagination && pagination.total_pages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                {isRtl
                  ? `صفحة ${pagination.page} من ${pagination.total_pages} (${pagination.total_items} إشعار)`
                  : `Page ${pagination.page} of ${pagination.total_pages} (${pagination.total_items} notifications)`}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage(pagination.page - 1)}
                  aria-label={isRtl ? 'الصفحة السابقة' : 'Previous page'}
                  className="h-8 w-8 p-0"
                >
                  <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= pagination.total_pages}
                  onClick={() => setPage(pagination.page + 1)}
                  aria-label={isRtl ? 'الصفحة التالية' : 'Next page'}
                  className="h-8 w-8 p-0"
                >
                  <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {selectedNotificationId && (
        <Suspense fallback={null}>
          <NotificationDetailDrawer
            notificationId={selectedNotificationId}
            onClose={() => setSelectedNotificationId(null)}
            authMeta={authMeta}
          />
        </Suspense>
      )}
    </div>
  )
}
