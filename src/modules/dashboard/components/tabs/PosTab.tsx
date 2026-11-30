import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { Store, MonitorCheck, Wallet, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MetricCard } from '@/components/design-system/MetricCard'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type { DashboardAuthorizationMetadata } from '../../types/dashboard.types'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type PosSubView = 'terminals' | 'active-sessions' | 'awaiting-close' | 'cash-variances' | 'refunds'

export function PosTab({
  authMeta,
}: {
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()
  const { branchId, warehouseId, dateFrom, dateTo, search, page, pageSize, setPage } =
    useDashboardFilterStore()
  const [subView, setSubView] = useState<PosSubView>('terminals')

  const canView = authMeta.permissions['dashboard.pos.view']
  const canTerminals = authMeta.permissions['dashboard.pos.terminals.view']
  const canSessions = authMeta.permissions['dashboard.pos.sessions.view']
  const canSales = authMeta.permissions['dashboard.pos.sales.view']
  const canCashVar = authMeta.permissions['dashboard.pos.cash_variance.view']
  const canRefunds = authMeta.permissions['dashboard.pos.refunds.view']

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
    ['dashboard', 'pos', 'summary'],
    '/api/dashboard/pos/summary',
    filters,
    canView,
  )

  const cfg: Record<PosSubView, { path: string; perm: boolean }> = {
    terminals: { path: '/api/dashboard/pos/terminals', perm: canTerminals },
    'active-sessions': { path: '/api/dashboard/pos/active-sessions', perm: canSessions },
    'awaiting-close': { path: '/api/dashboard/pos/awaiting-close', perm: canSessions },
    'cash-variances': { path: '/api/dashboard/pos/cash-variances', perm: canCashVar },
    refunds: { path: '/api/dashboard/pos/refunds', perm: canRefunds },
  }
  const activeCfg = cfg[subView]

  const listQ = useDashboardQuery<{ items?: Array<Record<string, any>> } | Array<Record<string, any>>>(
    ['dashboard', 'pos', subView],
    activeCfg.path,
    filters,
    canView && activeCfg.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, any>, unknown>[]>(() => {
    if (subView === 'terminals') {
      return [
        { accessorKey: 'terminal_code', header: isRtl ? 'كود نقطة البيع' : 'Terminal Code' },
        { accessorKey: 'terminal_name', header: isRtl ? 'الاسم' : 'Name' },
        {
          accessorKey: 'operational_state',
          header: isRtl ? 'الحالة التشغيلية' : 'Operational State',
          cell: ({ row }) => (
            <AirtableBadge
              variant={
                row.original.operational_state === 'ACTIVE_IN_USE'
                  ? 'emerald'
                  : row.original.operational_state === 'MAINTENANCE'
                    ? 'amber'
                    : 'slate'
              }
            >
              {String(row.original.operational_state ?? row.original.status ?? '')}
            </AirtableBadge>
          ),
        },
        {
          accessorKey: 'has_open_register_session',
          header: isRtl ? 'درج مفتوح' : 'Register Open',
          cell: ({ row }) => (row.original.has_open_register_session ? 'Yes' : 'No'),
        },
      ]
    }

    if (subView === 'refunds') {
      const cols: ColumnDef<Record<string, any>, unknown>[] = [
        { accessorKey: 'refund_number', header: isRtl ? 'رقم المرتجع' : 'Refund #' },
        { accessorKey: 'status', header: isRtl ? 'الحالة' : 'Status' },
        { accessorKey: 'created_at', header: isRtl ? 'التاريخ' : 'Created At' },
      ]
      if (canSales) {
        cols.push({
          accessorKey: 'total_amount',
          header: isRtl ? 'القيمة' : 'Refund Amount',
        })
      }
      return cols
    }

    const sessionCols: ColumnDef<Record<string, any>, unknown>[] = [
      { accessorKey: 'register_code', header: isRtl ? 'كود الدرج' : 'Register' },
      {
        accessorKey: 'register_session_status',
        header: isRtl ? 'حالة الجلسة' : 'Session Status',
        cell: ({ row }) => (
          <AirtableBadge variant="blue">
            {String(row.original.register_session_status ?? '')}
          </AirtableBadge>
        ),
      },
      { accessorKey: 'opened_at', header: isRtl ? 'وقت الفتح' : 'Opened At' },
    ]
    if (canSales) {
      sessionCols.push({
        accessorKey: 'cash_sales_total',
        header: isRtl ? 'مبيعات نقدية' : 'Cash Sales',
        cell: ({ row }) => row.original.cash_sales_total ?? '—',
      })
    }
    if (canCashVar) {
      sessionCols.push(
        {
          accessorKey: 'expected_closing_cash',
          header: isRtl ? 'النقد المتوقع' : 'Expected Cash',
          cell: ({ row }) => row.original.expected_closing_cash ?? '—',
        },
        {
          accessorKey: 'actual_closing_cash',
          header: isRtl ? 'النقد الفعلي' : 'Actual Cash',
          cell: ({ row }) => row.original.actual_closing_cash ?? '—',
        },
        {
          accessorKey: 'cash_variance',
          header: isRtl ? 'الفرق' : 'Variance',
          cell: ({ row }) => row.original.cash_variance ?? '—',
        },
      )
    }
    return sessionCols
  }, [subView, canSales, canCashVar, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.pos.view" />
  }

  const s = summaryQ.data?.data ?? {}
  const rows = Array.isArray(listQ.data?.data)
    ? listQ.data!.data
    : (listQ.data?.data?.items ?? [])

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label={isRtl ? 'نقاط البيع النشطة' : 'Active Terminals'}
          value={`${Number(s.active_terminals ?? 0)} / ${Number(s.total_terminals ?? 0)}`}
          icon={<MonitorCheck className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'جلسات درج مفتوحة' : 'Open Register Sessions'}
          value={Number(s.open_register_sessions ?? 0)}
          icon={<Store className="h-4 w-4" />}
        />
        {canSales && (
          <MetricCard
            label={isRtl ? 'إجمالي المبيعات' : 'Gross POS Sales'}
            value={
              s.gross_sales_amount !== null && s.gross_sales_amount !== undefined
                ? Number(s.gross_sales_amount).toLocaleString()
                : '—'
            }
            unit={s.currency_code ?? ''}
            icon={<Wallet className="h-4 w-4" />}
          />
        )}
        {canCashVar && (
          <MetricCard
            label={isRtl ? 'صافي فروقات الدرج' : 'Net Cash Variance'}
            value={
              s.net_cash_variance !== null && s.net_cash_variance !== undefined
                ? Number(s.net_cash_variance).toLocaleString()
                : '0'
            }
            unit={s.currency_code ?? ''}
            icon={<RotateCcw className="h-4 w-4" />}
          />
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {canTerminals && (
          <Button size="sm" variant={subView === 'terminals' ? 'default' : 'outline'} onClick={() => setSubView('terminals')}>
            {isRtl ? 'نقاط البيع' : 'Terminals'}
          </Button>
        )}
        {canSessions && (
          <>
            <Button size="sm" variant={subView === 'active-sessions' ? 'default' : 'outline'} onClick={() => setSubView('active-sessions')}>
              {isRtl ? 'جلسات نشطة' : 'Active Sessions'}
            </Button>
            <Button size="sm" variant={subView === 'awaiting-close' ? 'default' : 'outline'} onClick={() => setSubView('awaiting-close')}>
              {isRtl ? 'بانتظار الإغلاق' : 'Awaiting Close'}
            </Button>
          </>
        )}
        {canCashVar && (
          <Button size="sm" variant={subView === 'cash-variances' ? 'default' : 'outline'} onClick={() => setSubView('cash-variances')}>
            {isRtl ? 'فروقات النقدية' : 'Cash Variances'}
          </Button>
        )}
        {canRefunds && (
          <Button size="sm" variant={subView === 'refunds' ? 'default' : 'outline'} onClick={() => setSubView('refunds')}>
            {isRtl ? 'المرتجعات' : 'Refunds'}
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
        <DashboardDeniedCard permission="dashboard.pos.terminals.view" />
      )}
    </div>
  )
}
