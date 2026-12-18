import type { ColumnDef } from '@tanstack/react-table'
import { AlertTriangle, ClipboardCheck, Lock, RefreshCw } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { MetricCard } from '@/components/design-system/MetricCard'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { extractDashboardRows, useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type {
  DashboardAuthorizationMetadata,
  StockCountRecountRowDTO,
  StockCountSessionRowDTO,
  StockCountSummaryDTO,
  StockCountVarianceRowDTO,
} from '../../types/dashboard.types'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

const StockCountDetailDrawer = lazy(() =>
  import('../drawers/StockCountDetailDrawer').then((m) => ({
    default: m.StockCountDetailDrawer,
  })),
)

type ScSubView =
  | 'active'
  | 'planned'
  | 'awaiting-review'
  | 'awaiting-approval'
  | 'variances'
  | 'recounts'

export function StockCountTab({ authMeta }: { authMeta: DashboardAuthorizationMetadata }) {
  const { isRtl } = useLanguage()
  const {
    branchId,
    warehouseId,
    dateFrom,
    dateTo,
    search,
    page,
    pageSize,
    activeSubView,
    setActiveSubView,
    setPage,
  } = useDashboardFilterStore()
  const [selectedCountId, setSelectedCountId] = useState<string | null>(null)

  const canView = authMeta.permissions['dashboard.stock_count.view']
  const canActive = authMeta.permissions['dashboard.stock_count.active.view']
  const canProgress = authMeta.permissions['dashboard.stock_count.progress.view']
  const canApprovals = authMeta.permissions['dashboard.stock_count.approvals.view']
  const canVariances = authMeta.permissions['dashboard.stock_count.variances.view']
  const canRecounts = authMeta.permissions['dashboard.stock_count.recounts.view']
  const canValuation = authMeta.permissions['dashboard.inventory.valuation.view']

  const subViewConfigs: Array<{
    key: ScSubView
    path: string
    perm: boolean
    en: string
    ar: string
  }> = useMemo(
    () => [
      {
        key: 'active',
        path: '/api/dashboard/stock-count/active',
        perm: canActive,
        en: 'Active',
        ar: 'النشطة',
      },
      {
        key: 'planned',
        path: '/api/dashboard/stock-count/planned',
        perm: canActive,
        en: 'Planned',
        ar: 'المخططة',
      },
      {
        key: 'awaiting-review',
        path: '/api/dashboard/stock-count/awaiting-review',
        perm: canProgress || canApprovals,
        en: 'Awaiting Review',
        ar: 'بانتظار المراجعة',
      },
      {
        key: 'awaiting-approval',
        path: '/api/dashboard/stock-count/awaiting-approval',
        perm: canApprovals,
        en: 'Awaiting Approval',
        ar: 'بانتظار الاعتماد',
      },
      {
        key: 'variances',
        path: '/api/dashboard/stock-count/variances',
        perm: canVariances,
        en: 'Variances',
        ar: 'الفروقات',
      },
      {
        key: 'recounts',
        path: '/api/dashboard/stock-count/recounts',
        perm: canRecounts,
        en: 'Recounts',
        ar: 'إعادة العد',
      },
    ],
    [canActive, canProgress, canApprovals, canVariances, canRecounts],
  )

  const resolvedSubView = useMemo(() => {
    const requested = subViewConfigs.find((c) => c.key === activeSubView)
    if (requested?.perm) return requested
    return subViewConfigs.find((c) => c.perm) ?? subViewConfigs[0]
  }, [subViewConfigs, activeSubView])

  const filters = {
    branch_id: branchId || undefined,
    warehouse_id: warehouseId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    search: search || undefined,
    page,
    page_size: pageSize,
  }

  const summaryQ = useDashboardQuery<StockCountSummaryDTO>(
    ['dashboard', 'stock-count', 'summary'],
    '/api/dashboard/stock-count/summary',
    { branch_id: branchId || undefined, warehouse_id: warehouseId || undefined },
    canView,
  )

  const listQ = useDashboardQuery<
    StockCountSessionRowDTO[] | StockCountVarianceRowDTO[] | StockCountRecountRowDTO[]
  >(
    ['dashboard', 'stock-count', resolvedSubView.key],
    resolvedSubView.path,
    filters,
    canView && resolvedSubView.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, unknown>, unknown>[]>(() => {
    if (resolvedSubView.key === 'variances') {
      const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
        { accessorKey: 'count_reference', header: isRtl ? 'رقم الجرد' : 'Count #' },
        { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
        { accessorKey: 'inventory_code', header: 'SKU' },
        { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
        { accessorKey: 'expected_quantity', header: isRtl ? 'المتوقع' : 'Expected' },
        { accessorKey: 'final_counted_quantity', header: isRtl ? 'المعدود' : 'Counted' },
        { accessorKey: 'variance_quantity', header: isRtl ? 'الفرق' : 'Variance Qty' },
        {
          accessorKey: 'recount_status',
          header: isRtl ? 'إعادة العد' : 'Recount',
          cell: ({ row }) => (
            <AirtableBadge variant="slate">
              {String(row.original.recount_status ?? 'NONE')}
            </AirtableBadge>
          ),
        },
      ]
      if (canValuation) {
        cols.push({
          accessorKey: 'variance_value',
          header: isRtl ? 'قيمة الفرق' : 'Variance Value',
          cell: ({ row }) => String(row.original.variance_value ?? '—'),
        })
      }
      return cols
    }
    if (resolvedSubView.key === 'recounts') {
      return [
        { accessorKey: 'count_reference', header: isRtl ? 'رقم الجرد' : 'Count #' },
        { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
        { accessorKey: 'inventory_code', header: 'SKU' },
        { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
        { accessorKey: 'round_number', header: isRtl ? 'الجولة' : 'Round' },
        { accessorKey: 'assignee_name', header: isRtl ? 'المكلف' : 'Assignee' },
        {
          accessorKey: 'status',
          header: isRtl ? 'الحالة' : 'Status',
          cell: ({ row }) => (
            <AirtableBadge variant="amber">{String(row.original.status ?? '')}</AirtableBadge>
          ),
        },
        { accessorKey: 'recount_reason', header: isRtl ? 'السبب' : 'Reason' },
      ]
    }
    return [
      { accessorKey: 'count_reference', header: isRtl ? 'رقم الجرد' : 'Count #' },
      { accessorKey: 'name', header: isRtl ? 'الجلسة' : 'Session Name' },
      { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
      { accessorKey: 'count_type', header: isRtl ? 'النوع' : 'Type' },
      {
        accessorKey: 'status',
        header: isRtl ? 'الحالة' : 'Status',
        cell: ({ row }) => (
          <AirtableBadge variant="amber">{String(row.original.status ?? '')}</AirtableBadge>
        ),
      },
      {
        accessorKey: 'progress_percent',
        header: isRtl ? 'نسبة الإنجاز' : 'Progress',
        cell: ({ row }) =>
          `${row.original.completed_eligible_items ?? 0}/${row.original.total_eligible_items ?? 0} (${row.original.progress_percent ?? 0}%)`,
      },
      { accessorKey: 'variance_count', header: isRtl ? 'الفروقات' : 'Variances' },
      {
        accessorKey: 'has_active_lock',
        header: isRtl ? 'القفل' : 'Lock',
        cell: ({ row }) =>
          row.original.has_active_lock ? (
            <AirtableBadge variant="rose">
              {String(row.original.lock_mode ?? 'LOCKED')}
            </AirtableBadge>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
    ]
  }, [resolvedSubView.key, canValuation, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.stock_count.view" />
  }

  const s = summaryQ.data?.data
  const rows = extractDashboardRows<Record<string, unknown>>(listQ.data?.data)

  return (
    <div className="space-y-5">
      {s && s.active_operational_locks > 0 && (
        <div role="status" className="flex items-center gap-2 rounded-lg border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] px-3.5 py-2 text-xs text-[var(--status-amber-text)]">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            {isRtl
              ? `يوجد ${s.active_operational_locks} قيود تشغيلية نشطة (${s.hard_freeze_warehouses} تجميد كامل، ${s.soft_lock_warehouses} قفل جزئي).`
              : `${s.active_operational_locks} active warehouse count operational lock(s) (${s.hard_freeze_warehouses} hard freeze, ${s.soft_lock_warehouses} soft lock). Unapproved variances remain excluded from official stock totals.`}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={isRtl ? 'جلسات جرد نشطة / مخططة' : 'Active / Planned Counts'}
          value={s ? `${s.active} / ${s.planned}` : '—'}
          icon={<ClipboardCheck className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'مراجعة / بانتظار الاعتماد' : 'Review / Awaiting Approval'}
          value={s ? `${s.awaiting_review} / ${s.awaiting_approval}` : '—'}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'أصناف بفروقات مفتوحة' : 'Open Variance Items'}
          value={s ? s.open_variance_items.toLocaleString() : '—'}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'جلسات تتطلب إعادة عد' : 'Recount Required Sessions'}
          value={s ? s.recount_required_sessions.toLocaleString() : '—'}
          icon={<RefreshCw className="h-4 w-4" />}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {subViewConfigs
          .filter((c) => c.perm)
          .map((c) => (
            <Button
              key={c.key}
              size="sm"
              variant={resolvedSubView.key === c.key ? 'default' : 'outline'}
              onClick={() => setActiveSubView(c.key)}
            >
              {isRtl ? c.ar : c.en}
            </Button>
          ))}
      </div>

      {resolvedSubView.perm ? (
        <DashboardDataTable
          columns={columns}
          data={rows}
          isLoading={listQ.isLoading}
          isFetching={listQ.isFetching}
          error={listQ.error}
          onRetry={() => void listQ.refetch()}
          onRowClick={(row) => {
            const countId = row.count_id as string | undefined
            if (countId) setSelectedCountId(countId)
          }}
          pagination={listQ.data?.pagination}
          onPageChange={setPage}
        />
      ) : (
        <DashboardDeniedCard permission="dashboard.stock_count.active.view" />
      )}

      {selectedCountId && (
        <Suspense fallback={null}>
          <StockCountDetailDrawer
            countId={selectedCountId}
            onClose={() => setSelectedCountId(null)}
            authMeta={authMeta}
          />
        </Suspense>
      )}
    </div>
  )
}
