import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Boxes,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Package,
  ShoppingCart,
  Store,
  TrendingUp,
} from 'lucide-react'
import { useState } from 'react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { MetricCard } from '@/components/design-system/MetricCard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { extractDashboardRows, useDashboardQuery, useInViewOnce } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type {
  AttentionAlertDTO,
  DashboardAuthorizationMetadata,
  OverviewActivityItemDTO,
  OverviewSummaryDTO,
  OverviewTrendsResponseDTO,
} from '../../types/dashboard.types'
import { DashboardTrendChart } from '../charts/DashboardSvgCharts'
import { DashboardDeniedCard, DashboardEmptyState } from '../DashboardEmptyOrDenied'

type TrendMetricKey =
  | 'sales_count'
  | 'purchase_orders_count'
  | 'inventory_movements_count'
  | 'transfers_count'

export function OverviewTab({ authMeta }: { authMeta: DashboardAuthorizationMetadata }) {
  const { isRtl } = useLanguage()
  const {
    branchId,
    warehouseId,
    dateFrom,
    dateTo,
    search,
    page,
    pageSize,
    hiddenWidgets,
    setPage,
    navigateToTarget,
  } = useDashboardFilterStore()
  const [trendMetric, setTrendMetric] = useState<TrendMetricKey>('sales_count')
  const { ref: trendsContainerRef, isInView: trendsInView } = useInViewOnce('150px')

  const scopeFilters = {
    branch_id: branchId || undefined,
    warehouse_id: warehouseId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
  }
  const pagedFilters = {
    ...scopeFilters,
    search: search || undefined,
    page,
    page_size: pageSize,
  }

  const canViewOverview = authMeta.permissions['dashboard.overview.view']
  const canViewKpis = authMeta.permissions['dashboard.kpis.view']
  const canViewAttention = authMeta.permissions['dashboard.attention.view']
  const canViewActivity = authMeta.permissions['dashboard.activity.view']
  const canViewValuation = authMeta.permissions['dashboard.inventory.valuation.view']
  const canViewCashVar = authMeta.permissions['dashboard.pos.cash_variance.view']

  // Single deduplicated KPI/Summary fetch: prefer /summary when overview.view is granted,
  // and fall back to /kpis only when caller has kpis.view without overview.view.
  const kpiEndpoint = canViewOverview
    ? '/api/dashboard/overview/summary'
    : '/api/dashboard/overview/kpis'
  const summaryQ = useDashboardQuery<OverviewSummaryDTO>(
    ['dashboard', 'overview', canViewOverview ? 'summary' : 'kpis'],
    kpiEndpoint,
    scopeFilters,
    canViewOverview || canViewKpis,
  )

  const attentionQ = useDashboardQuery<AttentionAlertDTO[]>(
    ['dashboard', 'overview', 'attention'],
    '/api/dashboard/overview/attention',
    pagedFilters,
    canViewOverview && canViewAttention && !hiddenWidgets['overview.attention'],
  )

  const activityQ = useDashboardQuery<OverviewActivityItemDTO[]>(
    ['dashboard', 'overview', 'activity'],
    '/api/dashboard/overview/activity',
    pagedFilters,
    canViewOverview && canViewActivity && !hiddenWidgets['overview.activity'],
  )

  const trendsQ = useDashboardQuery<OverviewTrendsResponseDTO>(
    ['dashboard', 'overview', 'trends'],
    '/api/dashboard/overview/trends',
    scopeFilters,
    canViewOverview && !hiddenWidgets['overview.trends'] && trendsInView,
    { staleTime: 60_000 },
  )

  if (!canViewOverview && !canViewKpis) {
    return <DashboardDeniedCard permission="dashboard.overview.view" />
  }

  const summary = summaryQ.data?.data
  const alerts = extractDashboardRows<AttentionAlertDTO>(attentionQ.data?.data)
  const activities = extractDashboardRows<OverviewActivityItemDTO>(activityQ.data?.data)
  const activityPagination = activityQ.data?.pagination
  const trendsSeries = trendsQ.data?.data?.series ?? []
  const trendsCurrency = trendsQ.data?.data?.currency_code ?? null

  const scopePayload = {
    is_unrestricted: authMeta.scope.is_unrestricted,
    allowed_branch_ids: authMeta.scope.allowed_branch_ids,
    allowed_warehouse_ids: authMeta.scope.allowed_warehouse_ids,
  }

  return (
    <div className="space-y-6">
      {(canViewKpis || canViewOverview) && !hiddenWidgets['overview.kpis'] && (
        <div className="space-y-4">
          {/* Primary Executive KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <MetricCard
              label={isRtl ? 'المنتجات النشطة / الإجمالي' : 'Products (Active / Total)'}
              value={
                summary?.products
                  ? `${summary.products.active.toLocaleString()} / ${summary.products.total.toLocaleString()}`
                  : '—'
              }
              icon={<Package className="h-4 w-4" />}
            />
            <MetricCard
              label={isRtl ? 'المتاح بالمخزون' : 'Available Stock'}
              value={
                summary?.inventory
                  ? Number(summary.inventory.available_quantity).toLocaleString()
                  : '—'
              }
              icon={<Boxes className="h-4 w-4" />}
            />
            {canViewValuation && (
              <MetricCard
                label={isRtl ? 'قيمة المخزون' : 'Inventory Valuation'}
                value={
                  summary?.inventory?.stock_valuation !== null &&
                  summary?.inventory?.stock_valuation !== undefined
                    ? Number(summary.inventory.stock_valuation).toLocaleString(undefined, {
                        maximumFractionDigits: 2,
                      })
                    : '—'
                }
                unit={summary?.inventory?.currency_code ?? ''}
                icon={<Boxes className="h-4 w-4" />}
              />
            )}
            <MetricCard
              label={isRtl ? 'نقص / نفاد المخزون' : 'Low / Out of Stock'}
              value={
                summary?.inventory
                  ? `${summary.inventory.low_stock_count} / ${summary.inventory.out_of_stock_count}`
                  : '—'
              }
              icon={<AlertTriangle className="h-4 w-4" />}
            />
            <MetricCard
              label={isRtl ? 'مخزون وارد منتظر' : 'Incoming Stock Qty'}
              value={
                summary?.inventory
                  ? Number(summary.inventory.incoming_stock_quantity).toLocaleString()
                  : '—'
              }
              icon={<ShoppingCart className="h-4 w-4" />}
            />
          </div>

          {/* Operational Domain Breakdown Strip (All 5 Spec Domains) */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Card className="p-3.5 text-xs">
              <div className="flex items-center justify-between font-semibold text-foreground">
                <span>{isRtl ? 'كتالوج المنتجات' : 'Product Lifecycle'}</span>
                <Package className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 font-mono text-[11px]">
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'مسودة' : 'Draft'}</div>
                  <div className="font-semibold">{summary?.products?.draft ?? 0}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'غير نشط' : 'Inactive'}</div>
                  <div className="font-semibold">{summary?.products?.inactive ?? 0}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'للاعتماد' : 'Pending'}</div>
                  <div className="font-semibold text-[var(--status-amber-text)]">
                    {summary?.products?.awaiting_approval ?? 0}
                  </div>
                </div>
              </div>
            </Card>

            <Card className="p-3.5 text-xs">
              <div className="flex items-center justify-between font-semibold text-foreground">
                <span>{isRtl ? 'خط المشتريات' : 'Purchasing Pipeline'}</span>
                <ShoppingCart className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <div className="mt-2 grid grid-cols-4 gap-2 font-mono text-[11px]">
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'الإجمالي' : 'Total'}</div>
                  <div className="font-semibold">{summary?.purchasing?.total_orders ?? 0}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'اعتماد' : 'Approval'}</div>
                  <div className="font-semibold">{summary?.purchasing?.pending_approval ?? 0}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'جزئي' : 'Partial'}</div>
                  <div className="font-semibold">
                    {summary?.purchasing?.partially_received ?? 0}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'متأخر' : 'Overdue'}</div>
                  <div className="font-semibold text-[var(--status-rose-text)]">
                    {summary?.purchasing?.overdue ?? 0}
                  </div>
                </div>
              </div>
            </Card>

            <Card className="p-3.5 text-xs">
              <div className="flex items-center justify-between font-semibold text-foreground">
                <span>{isRtl ? 'نقاط البيع والورديات' : 'POS & Shifts'}</span>
                <Store className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <div className="mt-2 grid grid-cols-4 gap-2 font-mono text-[11px]">
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'الأجهزة' : 'Terminals'}</div>
                  <div className="font-semibold">{summary?.pos?.open_terminals ?? 0}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'الجلسات' : 'Registers'}</div>
                  <div className="font-semibold">{summary?.pos?.active_register_sessions ?? 0}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'الورديات' : 'Shifts'}</div>
                  <div className="font-semibold">{summary?.pos?.active_employee_shifts ?? 0}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">
                    {canViewCashVar ? (isRtl ? 'فروقات' : 'Var.') : isRtl ? 'إغلاق' : 'Closing'}
                  </div>
                  <div className="font-semibold text-[var(--status-amber-text)]">
                    {canViewCashVar
                      ? (summary?.pos?.cash_reconciliation_discrepancies ?? 0)
                      : (summary?.pos?.sessions_awaiting_closure ?? 0)}
                  </div>
                </div>
              </div>
            </Card>

            <Card className="p-3.5 text-xs">
              <div className="flex items-center justify-between font-semibold text-foreground">
                <span>{isRtl ? 'الجرد المخزني' : 'Stock Counts'}</span>
                <ClipboardCheck className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <div className="mt-2 grid grid-cols-4 gap-2 font-mono text-[11px]">
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'نشط' : 'Active'}</div>
                  <div className="font-semibold">{summary?.stock_count?.active_counts ?? 0}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'مراجعة' : 'Review'}</div>
                  <div className="font-semibold">{summary?.stock_count?.pending_review ?? 0}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'اعتماد' : 'Approve'}</div>
                  <div className="font-semibold">
                    {summary?.stock_count?.awaiting_approval ?? 0}
                  </div>
                </div>
                <div>
                  <div className="text-muted-foreground">{isRtl ? 'فروقات' : 'Var.'}</div>
                  <div className="font-semibold text-[var(--status-amber-text)]">
                    {summary?.stock_count?.items_with_variances ?? 0}
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Attention Queue & Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {canViewAttention && !hiddenWidgets['overview.attention'] && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle as="h2" className="flex items-center gap-2 text-sm font-semibold">
                <AlertTriangle className="h-4 w-4 text-[var(--status-amber-text)]" aria-hidden="true" />
                {isRtl ? 'تنبيهات تتطلب المتابعة' : 'Operational Attention Queue'}
              </CardTitle>
              <AirtableBadge variant="amber">
                {attentionQ.data?.pagination?.total_items ?? alerts.length}
              </AirtableBadge>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {attentionQ.isLoading && alerts.length === 0 ? (
                <div role="status" aria-live="polite" className="py-8 text-center text-xs text-muted-foreground">
                  {isRtl ? 'جارٍ تحميل التنبيهات...' : 'Loading attention alerts...'}
                </div>
              ) : attentionQ.isError && alerts.length === 0 ? (
                <div role="alert" className="rounded-lg border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3 text-xs text-[var(--status-rose-text)]">
                  {isRtl ? 'تعذر تحميل تنبيهات المتابعة.' : 'Failed to load operational alerts.'}
                </div>
              ) : alerts.length === 0 ? (
                <DashboardEmptyState
                  labelEn="No active operational alerts."
                  labelAr="لا توجد تنبيهات تشغيلية حالياً."
                />
              ) : (
                alerts.map((alert) => {
                  const canNavigate = Boolean(
                    alert.navigation_target &&
                      (!alert.required_permission ||
                        authMeta.permissions[alert.required_permission]),
                  )
                  const badgeVariant =
                    alert.severity === 'CRITICAL'
                      ? 'rose'
                      : alert.severity === 'HIGH'
                        ? 'amber'
                        : alert.severity === 'MEDIUM'
                          ? 'blue'
                          : 'slate'

                  return (
                    <div
                      key={alert.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/70 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <AirtableBadge variant={badgeVariant} dot>
                            {alert.alert_type}
                          </AirtableBadge>
                          <span className="truncate font-medium text-foreground">
                            {alert.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {alert.description}
                          {alert.warehouse_name
                            ? ` • ${alert.warehouse_name}`
                            : alert.branch_name
                              ? ` • ${alert.branch_name}`
                              : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {canNavigate && (
                          <button
                            type="button"
                            onClick={() => navigateToTarget(alert.navigation_target, scopePayload)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-primary-text transition-colors hover:bg-accent"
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
              <CardTitle as="h2" className="flex items-center gap-2 text-sm font-semibold">
                <Activity className="h-4 w-4 text-[var(--status-teal-text)]" aria-hidden="true" />
                {isRtl ? 'أحدث الأنشطة التشغيلية' : 'Recent Operational Activity'}
              </CardTitle>
              <ClipboardCheck className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </CardHeader>
            <CardContent className="space-y-2.5">
              {activityQ.isLoading && activities.length === 0 ? (
                <div role="status" aria-live="polite" className="py-8 text-center text-xs text-muted-foreground">
                  {isRtl ? 'جارٍ تحميل الأنشطة...' : 'Loading recent activity...'}
                </div>
              ) : activityQ.isError && activities.length === 0 ? (
                <div role="alert" className="rounded-lg border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3 text-xs text-[var(--status-rose-text)]">
                  {isRtl ? 'تعذر تحميل سجل الأنشطة.' : 'Failed to load recent activity.'}
                </div>
              ) : activities.length === 0 ? (
                <DashboardEmptyState
                  labelEn="No recent activity events in range."
                  labelAr="لا توجد أحداث نشاط مسجلة في هذه الفترة."
                />
              ) : (
                <>
                  {activities.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/70 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <AirtableBadge variant="slate">{act.domain}</AirtableBadge>
                          <span className="truncate font-medium text-foreground">
                            {act.reference}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          {act.description}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {new Date(act.occurred_at).toLocaleString()}
                      </span>
                    </div>
                  ))}

                  {activityPagination && activityPagination.total_pages > 1 && (
                    <div className="flex items-center justify-between pt-2 text-[11px] text-muted-foreground">
                      <span>
                        {isRtl
                          ? `صفحة ${activityPagination.page} من ${activityPagination.total_pages}`
                          : `Page ${activityPagination.page} of ${activityPagination.total_pages}`}
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={activityPagination.page <= 1}
                          onClick={() => setPage(activityPagination.page - 1)}
                          aria-label={isRtl ? 'الصفحة السابقة' : 'Previous page'}
                          className="h-7 w-7 p-0"
                        >
                          <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={activityPagination.page >= activityPagination.total_pages}
                          onClick={() => setPage(activityPagination.page + 1)}
                          aria-label={isRtl ? 'الصفحة التالية' : 'Next page'}
                          className="h-7 w-7 p-0"
                        >
                          <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Viewport-Lazy Overview Operational Trends (/api/dashboard/overview/trends) */}
      {canViewOverview && !hiddenWidgets['overview.trends'] && (
        <div ref={trendsContainerRef}>
          <Card>
            <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle as="h2" className="flex items-center gap-2 text-sm font-semibold">
                <TrendingUp className="h-4 w-4 text-[var(--status-emerald-text)]" aria-hidden="true" />
                {isRtl ? 'اتجاهات العمليات اليومية' : 'Daily Operational Trends'}
                {trendsCurrency && <AirtableBadge variant="slate">{trendsCurrency}</AirtableBadge>}
              </CardTitle>
              <div role="group" aria-label={isRtl ? 'مقاييس الاتجاهات' : 'Trend metric selector'} className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['sales_count', isRtl ? 'فواتير البيع' : 'Sales'],
                    ['purchase_orders_count', isRtl ? 'أوامر الشراء' : 'Purchase Orders'],
                    ['inventory_movements_count', isRtl ? 'حركات المخزون' : 'Stock Movements'],
                    ['transfers_count', isRtl ? 'التحويلات' : 'Transfers'],
                  ] as const
                ).map(([key, label]) => (
                  <Button
                    key={key}
                    type="button"
                    size="sm"
                    aria-pressed={trendMetric === key}
                    variant={trendMetric === key ? 'default' : 'outline'}
                    onClick={() => setTrendMetric(key)}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </CardHeader>
            <CardContent>
              {trendsQ.isLoading || !trendsInView ? (
                <div role="status" aria-live="polite" className="flex h-44 items-center justify-center text-xs text-muted-foreground">
                  {isRtl ? 'جارٍ تحضير مخطط الاتجاهات...' : 'Loading operational trends...'}
                </div>
              ) : trendsQ.isError ? (
                <div role="alert" className="flex h-44 items-center justify-center rounded-lg border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] text-xs text-[var(--status-rose-text)]">
                  {isRtl ? 'تعذر تحميل مخطط الاتجاهات.' : 'Failed to load operational trends.'}
                </div>
              ) : (
                <DashboardTrendChart
                  primaryLabel={
                    trendMetric === 'sales_count'
                      ? isRtl
                        ? 'فواتير البيع'
                        : 'Sales Invoices'
                      : trendMetric === 'purchase_orders_count'
                        ? isRtl
                          ? 'أوامر الشراء'
                          : 'Purchase Orders'
                        : trendMetric === 'inventory_movements_count'
                          ? isRtl
                            ? 'حركات المخزون'
                            : 'Inventory Movements'
                          : isRtl
                            ? 'التحويلات'
                            : 'Transfers'
                  }
                  points={trendsSeries.map((pt) => ({
                    label: pt.bucket_date,
                    value: pt[trendMetric],
                  }))}
                />
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
