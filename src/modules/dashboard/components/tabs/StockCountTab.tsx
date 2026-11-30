import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ClipboardCheck, Lock, RefreshCw, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MetricCard } from '@/components/design-system/MetricCard'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type { DashboardAuthorizationMetadata } from '../../types/dashboard.types'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type ScSubView = 'active' | 'planned' | 'awaiting-approval' | 'variances' | 'recounts'

export function StockCountTab({
  authMeta,
}: {
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()
  const { branchId, warehouseId, dateFrom, dateTo, search, page, pageSize, setPage } =
    useDashboardFilterStore()
  const [subView, setSubView] = useState<ScSubView>('active')

  const canView = authMeta.permissions['dashboard.stock_count.view']
  const canActive = authMeta.permissions['dashboard.stock_count.active.view']
  const canApprovals = authMeta.permissions['dashboard.stock_count.approvals.view']
  const canVariances = authMeta.permissions['dashboard.stock_count.variances.view']
  const canRecounts = authMeta.permissions['dashboard.stock_count.recounts.view']
  const canValuation = authMeta.permissions['dashboard.inventory.valuation.view']

  const filters = {
    branch_id: branchId || undefined,
    warehouse_id: warehouseId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
    search: search || undefined,
    page,
    page_size: pageSize,
  }

  const summaryQ = useDashboardQuery<Record<string, any>>(
    ['dashboard', 'stock-count', 'summary'],
    '/api/dashboard/stock-count/summary',
    filters,
    canView,
  )

  const cfg: Record<ScSubView, { path: string; perm: boolean }> = {
    active: { path: '/api/dashboard/stock-count/active', perm: canActive },
    planned: { path: '/api/dashboard/stock-count/planned', perm: canActive },
    'awaiting-approval': { path: '/api/dashboard/stock-count/awaiting-approval', perm: canApprovals },
    variances: { path: '/api/dashboard/stock-count/variances', perm: canVariances },
    recounts: { path: '/api/dashboard/stock-count/recounts', perm: canRecounts },
  }
  const activeCfg = cfg[subView]

  const listQ = useDashboardQuery<{ items?: Array<Record<string, any>> } | Array<Record<string, any>>>(
    ['dashboard', 'stock-count', subView],
    activeCfg.path,
    filters,
    canView && activeCfg.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, any>, unknown>[]>(() => {
    if (subView === 'variances') {
      const cols: ColumnDef<Record<string, any>, unknown>[] = [
        { accessorKey: 'count_number', header: isRtl ? 'رقم الجرد' : 'Count #' },
        { accessorKey: 'sku', header: 'SKU' },
        { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
        { accessorKey: 'expected_quantity', header: isRtl ? 'المتوقع' : 'Expected' },
        { accessorKey: 'final_counted_quantity', header: isRtl ? 'المعدود' : 'Counted' },
        { accessorKey: 'variance_quantity', header: isRtl ? 'الفرق' : 'Variance Qty' },
      ]
      if (canValuation) {
        cols.push({
          accessorKey: 'variance_value',
          header: isRtl ? 'قيمة الفرق' : 'Variance Value',
          cell: ({ row }) => row.original.variance_value ?? '—',
        })
      }
      return cols
    }
    if (subView === 'recounts') {
      return [
        { accessorKey: 'count_number', header: isRtl ? 'رقم الجرد' : 'Count #' },
        { accessorKey: 'sku', header: 'SKU' },
        { accessorKey: 'round_number', header: isRtl ? 'الجولة' : 'Round' },
        { accessorKey: 'status', header: isRtl ? 'الحالة' : 'Status' },
        { accessorKey: 'recount_reason', header: isRtl ? 'السبب' : 'Reason' },
      ]
    }
    return [
      { accessorKey: 'count_number', header: isRtl ? 'رقم الجرد' : 'Count #' },
      { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
      { accessorKey: 'count_type', header: isRtl ? 'النوع' : 'Type' },
      {
        accessorKey: 'status',
        header: isRtl ? 'الحالة' : 'Status',
        cell: ({ row }) => (
          <AirtableBadge variant="amber">
            {String(row.original.status ?? '')}
          </AirtableBadge>
        ),
      },
      { accessorKey: 'progress_percentage', header: isRtl ? 'نسبة الإنجاز %' : 'Progress %' },
    ]
  }, [subView, canValuation, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.stock_count.view" />
  }

  const s = summaryQ.data?.data ?? {}
  const rows = Array.isArray(listQ.data?.data)
    ? listQ.data!.data
    : (listQ.data?.data?.items ?? [])

  return (
    <div className="space-y-5">
      {Number(s.active_operational_locks_count ?? 0) > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-300">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            {isRtl
              ? `يوجد ${s.active_operational_locks_count} قيود تشغيلية نشطة بسبب جلسات الجرد الجارية.`
              : `${s.active_operational_locks_count} active warehouse count operational lock(s) in effect. Unapproved variances remain excluded from official stock totals.`}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          label={isRtl ? 'جلسات جرد نشطة' : 'Active Count Sessions'}
          value={Number(s.active_sessions_count ?? 0)}
          icon={<ClipboardCheck className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'بانتظار الاعتماد' : 'Awaiting Approval'}
          value={Number(s.awaiting_approval_count ?? 0)}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'طلبات إعادة عد مفتوحة' : 'Open Recounts'}
          value={Number(s.open_recounts_count ?? 0)}
          icon={<RefreshCw className="h-4 w-4" />}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {canActive && (
          <>
            <Button size="sm" variant={subView === 'active' ? 'default' : 'outline'} onClick={() => setSubView('active')}>
              {isRtl ? 'النشطة' : 'Active'}
            </Button>
            <Button size="sm" variant={subView === 'planned' ? 'default' : 'outline'} onClick={() => setSubView('planned')}>
              {isRtl ? 'المخططة' : 'Planned'}
            </Button>
          </>
        )}
        {canApprovals && (
          <Button size="sm" variant={subView === 'awaiting-approval' ? 'default' : 'outline'} onClick={() => setSubView('awaiting-approval')}>
            {isRtl ? 'بانتظار الاعتماد' : 'Awaiting Approval'}
          </Button>
        )}
        {canVariances && (
          <Button size="sm" variant={subView === 'variances' ? 'default' : 'outline'} onClick={() => setSubView('variances')}>
            {isRtl ? 'الفروقات' : 'Variances'}
          </Button>
        )}
        {canRecounts && (
          <Button size="sm" variant={subView === 'recounts' ? 'default' : 'outline'} onClick={() => setSubView('recounts')}>
            {isRtl ? 'إعادة العد' : 'Recounts'}
          </Button>
        )}
      </div>

      {activeCfg.perm ? (
        <DashboardDataTable
          columns={columns}
          data={rows}
          isLoading={listQ.isLoading}
          pagination={listQ.data?.pagination}
          onPageChange={setPage}
        />
      ) : (
        <DashboardDeniedCard permission="dashboard.stock_count.active.view" />
      )}
    </div>
  )
}
