import {
  AlertTriangle,
  Activity,
  Boxes,
  ShoppingCart,
  Store,
  ClipboardCheck,
  Bell,
  ArrowRight,
} from 'lucide-react'
import { MetricCard } from '@/components/design-system/MetricCard'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type { DashboardTabKey } from '../../realtime/useDashboardRealtime'
import type { DashboardAuthorizationMetadata } from '../../types/dashboard.types'
import { DashboardDeniedCard, DashboardEmptyState } from '../DashboardEmptyOrDenied'

export function OverviewTab({
  authMeta,
}: {
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()
  const { branchId, warehouseId, dateFrom, dateTo, hiddenWidgets, setActiveTab } =
    useDashboardFilterStore()
  const filters = {
    branch_id: branchId || undefined,
    warehouse_id: warehouseId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
  }

  const canViewOverview = authMeta.permissions['dashboard.overview.view']
  const canViewKpis = authMeta.permissions['dashboard.kpis.view']
  const canViewAttention = authMeta.permissions['dashboard.attention.view']
  const canViewActivity = authMeta.permissions['dashboard.activity.view']
  const canViewValuation = authMeta.permissions['dashboard.inventory.valuation.view']
  const canViewCashVar = authMeta.permissions['dashboard.pos.cash_variance.view']

  const summaryQ = useDashboardQuery<Record<string, any>>(
    ['dashboard', 'overview', 'summary'],
    '/api/dashboard/overview/summary',
    filters,
    canViewOverview,
  )
  const kpisQ = useDashboardQuery<Record<string, any>>(
    ['dashboard', 'overview', 'kpis'],
    '/api/dashboard/overview/kpis',
    filters,
    canViewOverview && canViewKpis,
  )
  const attentionQ = useDashboardQuery<{ alerts?: Array<Record<string, any>> } | Array<Record<string, any>>>(
    ['dashboard', 'overview', 'attention'],
    '/api/dashboard/overview/attention',
    filters,
    canViewOverview && canViewAttention,
  )
  const activityQ = useDashboardQuery<{ items?: Array<Record<string, any>> }>(
    ['dashboard', 'overview', 'activity'],
    '/api/dashboard/overview/activity',
    filters,
    canViewOverview && canViewActivity,
  )

  if (!canViewOverview) {
    return <DashboardDeniedCard permission="dashboard.overview.view" />
  }

  const kpiRoot = kpisQ.data?.data ?? summaryQ.data?.data ?? {}
  const kpis = kpiRoot.kpis ?? kpiRoot
  const alerts: Array<Record<string, any>> = Array.isArray(attentionQ.data?.data)
    ? attentionQ.data!.data
    : (attentionQ.data?.data?.alerts ?? [])
  const activities: Array<Record<string, any>> =
    activityQ.data?.data?.items ?? []

  return (
    <div className="space-y-6">
      {canViewKpis && !hiddenWidgets['overview.kpis'] && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <MetricCard
            label={isRtl ? 'المتاح بالمخزون' : 'Available Stock'}
            value={Number(kpis.available_stock_quantity ?? kpis.available_quantity ?? 0).toLocaleString()}
            icon={<Boxes className="h-4 w-4" />}
          />
          {canViewValuation && (
            <MetricCard
              label={isRtl ? 'قيمة المخزون' : 'Inventory Valuation'}
              value={
                kpis.inventory_valuation !== null && kpis.inventory_valuation !== undefined
                  ? Number(kpis.inventory_valuation).toLocaleString(undefined, {
                      maximumFractionDigits: 2,
                    })
                  : '—'
              }
              unit={kpiRoot.currency_code ?? ''}
              icon={<Boxes className="h-4 w-4" />}
            />
          )}
          <MetricCard
            label={isRtl ? 'أوامر شراء مفتوحة' : 'Open Purchase Orders'}
            value={Number(kpis.open_purchase_orders ?? kpis.open_po_count ?? 0)}
            icon={<ShoppingCart className="h-4 w-4" />}
          />
          <MetricCard
            label={isRtl ? 'جلسات نقاط البيع النشطة' : 'Active POS Sessions'}
            value={Number(kpis.active_pos_sessions ?? kpis.open_register_sessions ?? 0)}
            icon={<Store className="h-4 w-4" />}
          />
          {canViewCashVar && (
            <MetricCard
              label={isRtl ? 'صافي فروقات النقدية' : 'Net Cash Variance'}
              value={
                kpis.cash_variance_total !== null && kpis.cash_variance_total !== undefined
                  ? Number(kpis.cash_variance_total).toLocaleString()
                  : '0'
              }
              unit={kpiRoot.currency_code ?? ''}
              icon={<Store className="h-4 w-4" />}
            />
          )}
          <MetricCard
            label={isRtl ? 'إشعارات غير مقروءة' : 'Unread Alerts'}
            value={Number(kpis.unread_notifications ?? 0)}
            icon={<Bell className="h-4 w-4" />}
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {canViewAttention && !hiddenWidgets['overview.attention'] && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <AlertTriangle className="h-4 w-4 text-[var(--status-amber-text)]" />
                {isRtl ? 'تنبيهات تتطلب المتابعة' : 'Operational Attention Queue'}
              </CardTitle>
              <AirtableBadge variant="amber">{alerts.length}</AirtableBadge>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {alerts.length === 0 ? (
                <DashboardEmptyState
                  labelEn="No active operational alerts."
                  labelAr="لا توجد تنبيهات تشغيلية حالياً."
                />
              ) : (
                alerts.map((alert, idx) => {
                  const targetTab = alert.target_tab as DashboardTabKey | undefined
                  const requiredPerm = alert.required_permission as string | undefined
                  const canNavigate =
                    Boolean(targetTab) &&
                    (!requiredPerm ||
                      Boolean(
                        (authMeta.permissions as Record<string, boolean>)[
                          requiredPerm
                        ],
                      ))

                  return (
                    <div
                      key={String(alert.id ?? idx)}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/70 px-3 py-2.5 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <AirtableBadge
                            variant={
                              alert.severity === 'CRITICAL'
                                ? 'rose'
                                : alert.severity === 'WARNING'
                                  ? 'amber'
                                  : 'blue'
                            }
                            dot
                          >
                            {String(alert.domain ?? 'OPS')}
                          </AirtableBadge>
                          <span className="font-medium text-foreground">
                            {String(alert.title ?? alert.label ?? 'Alert')}
                          </span>
                        </div>
                        {alert.detail && (
                          <p className="text-[11px] text-muted-foreground">
                            {String(alert.detail)}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-foreground">
                          {String(alert.count ?? '')}
                        </span>
                        {canNavigate && targetTab && (
                          <button
                            type="button"
                            onClick={() => setActiveTab(targetTab)}
                            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-primary-text hover:bg-accent cursor-pointer transition-colors"
                          >
                            {isRtl ? 'عرض' : 'Inspect'}
                            <ArrowRight className="h-3 w-3 rtl:rotate-180" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </CardContent>
          </Card>
        )}

        {canViewActivity && !hiddenWidgets['overview.activity'] && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Activity className="h-4 w-4 text-[var(--status-teal-text)]" />
                {isRtl ? 'أحدث الأنشطة التشغيلية' : 'Recent Operational Activity'}
              </CardTitle>
              <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent className="space-y-2.5">
              {activities.length === 0 ? (
                <DashboardEmptyState
                  labelEn="No recent activity events in range."
                  labelAr="لا توجد أحداث نشاط مسجلة في هذه الفترة."
                />
              ) : (
                activities.slice(0, 10).map((act, idx) => (
                  <div
                    key={String(act.id ?? idx)}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <AirtableBadge variant="slate">
                          {String(act.domain ?? act.category ?? 'EVENT')}
                        </AirtableBadge>
                        <span className="truncate font-medium text-foreground">
                          {String(act.title ?? act.description ?? act.reference ?? 'Activity')}
                        </span>
                      </div>
                      {act.actor_name && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {String(act.actor_name)}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                      {act.occurred_at || act.created_at
                        ? new Date(String(act.occurred_at ?? act.created_at)).toLocaleString()
                        : ''}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
