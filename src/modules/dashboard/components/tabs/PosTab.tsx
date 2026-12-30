import type { ColumnDef } from '@tanstack/react-table'
import { MonitorCheck, RotateCcw, Store, Wallet } from 'lucide-react'
import { useMemo } from 'react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { MetricCard } from '@/components/design-system/MetricCard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { extractDashboardRows, useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type {
  DashboardAuthorizationMetadata,
  PosPaymentSummaryDTO,
  PosRefundRowDTO,
  PosRegisterSessionDTO,
  PosSalesSummaryDTO,
  PosSummaryDTO,
  PosTerminalStatusDTO,
} from '../../types/dashboard.types'
import { DashboardHorizontalBarChart } from '../charts/DashboardSvgCharts'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type PosSubView =
  | 'terminals'
  | 'register-sessions'
  | 'active-sessions'
  | 'awaiting-close'
  | 'cash-variances'
  | 'sales-summary'
  | 'payment-summary'
  | 'refunds'

export function PosTab({ authMeta }: { authMeta: DashboardAuthorizationMetadata }) {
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

  const canView = authMeta.permissions['dashboard.pos.view']
  const canTerminals = authMeta.permissions['dashboard.pos.terminals.view']
  const canSessions = authMeta.permissions['dashboard.pos.sessions.view']
  const canSales = authMeta.permissions['dashboard.pos.sales.view']
  const canPayments = authMeta.permissions['dashboard.pos.payments.view']
  const canCashVar = authMeta.permissions['dashboard.pos.cash_variance.view']
  const canRefunds = authMeta.permissions['dashboard.pos.refunds.view']

  const subViewConfigs: Array<{
    key: PosSubView
    path: string
    perm: boolean
    en: string
    ar: string
  }> = useMemo(
    () => [
      {
        key: 'terminals',
        path: '/api/dashboard/pos/terminals',
        perm: canTerminals,
        en: 'Terminals',
        ar: 'الأجهزة',
      },
      {
        key: 'register-sessions',
        path: '/api/dashboard/pos/register-sessions',
        perm: canSessions,
        en: 'All Sessions',
        ar: 'كل الجلسات',
      },
      {
        key: 'active-sessions',
        path: '/api/dashboard/pos/active-sessions',
        perm: canSessions,
        en: 'Active Sessions',
        ar: 'جلسات نشطة',
      },
      {
        key: 'awaiting-close',
        path: '/api/dashboard/pos/awaiting-close',
        perm: canSessions,
        en: 'Awaiting Close',
        ar: 'بانتظار الإغلاق',
      },
      {
        key: 'cash-variances',
        path: '/api/dashboard/pos/cash-variances',
        perm: canCashVar,
        en: 'Cash Variances',
        ar: 'فروقات النقدية',
      },
      {
        key: 'sales-summary',
        path: '/api/dashboard/pos/sales-summary',
        perm: canSales,
        en: 'Sales Summary',
        ar: 'ملخص المبيعات',
      },
      {
        key: 'payment-summary',
        path: '/api/dashboard/pos/payment-summary',
        perm: canPayments,
        en: 'Payment Mix',
        ar: 'وسائل الدفع',
      },
      {
        key: 'refunds',
        path: '/api/dashboard/pos/refunds',
        perm: canRefunds,
        en: 'Refunds',
        ar: 'المرتجعات',
      },
    ],
    [canTerminals, canSessions, canCashVar, canSales, canPayments, canRefunds],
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

  const summaryQ = useDashboardQuery<PosSummaryDTO>(
    ['dashboard', 'pos', 'summary'],
    '/api/dashboard/pos/summary',
    {
      branch_id: branchId || undefined,
      warehouse_id: warehouseId || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
    },
    canView,
  )

  const listQ = useDashboardQuery<
    | PosTerminalStatusDTO[]
    | PosRegisterSessionDTO[]
    | PosRefundRowDTO[]
    | PosSalesSummaryDTO
    | PosPaymentSummaryDTO
  >(
    ['dashboard', 'pos', resolvedSubView.key],
    resolvedSubView.path,
    filters,
    canView && resolvedSubView.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, unknown>, unknown>[]>(() => {
    if (resolvedSubView.key === 'terminals') {
      return [
        { accessorKey: 'terminal_code', header: isRtl ? 'كود نقطة البيع' : 'Terminal Code' },
        { accessorKey: 'terminal_name', header: isRtl ? 'الاسم' : 'Name' },
        { accessorKey: 'branch_name', header: isRtl ? 'الفرع' : 'Branch' },
        { accessorKey: 'assigned_warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
        {
          accessorKey: 'terminal_status',
          header: isRtl ? 'حالة الجهاز' : 'Terminal Status',
          cell: ({ row }) => (
            <AirtableBadge
              variant={
                row.original.terminal_status === 'ACTIVE'
                  ? 'emerald'
                  : row.original.terminal_status === 'MAINTENANCE'
                    ? 'amber'
                    : 'slate'
              }
            >
              {String(row.original.terminal_status ?? '')}
            </AirtableBadge>
          ),
        },
        {
          accessorKey: 'active_register_session_id',
          header: isRtl ? 'جلسة الدرج' : 'Register Session',
          cell: ({ row }) => (
            <AirtableBadge variant={row.original.active_register_session_id ? 'blue' : 'slate'}>
              {row.original.active_register_session_id
                ? isRtl
                  ? 'مفتوح'
                  : 'Open'
                : isRtl
                  ? 'لا توجد جلسة'
                  : 'None'}
            </AirtableBadge>
          ),
        },
        {
          accessorKey: 'assigned_employee_name',
          header: isRtl ? 'الموظف المناوب' : 'Active Shift Staff',
          cell: ({ row }) => String(row.original.assigned_employee_name ?? '—'),
        },
        {
          accessorKey: 'device_last_seen_at',
          header: isRtl ? 'آخر نبض جهاز' : 'Device Last Seen',
          cell: ({ row }) =>
            row.original.device_last_seen_at
              ? new Date(String(row.original.device_last_seen_at)).toLocaleString()
              : isRtl
                ? 'غير مسجل'
                : 'No telemetry',
        },
      ]
    }

    if (resolvedSubView.key === 'refunds') {
      const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
        { accessorKey: 'refund_number', header: isRtl ? 'رقم المرتجع' : 'Refund #' },
        { accessorKey: 'branch_name', header: isRtl ? 'الفرع' : 'Branch' },
        { accessorKey: 'refund_type', header: isRtl ? 'النوع' : 'Type' },
        {
          accessorKey: 'status',
          header: isRtl ? 'الحالة' : 'Status',
          cell: ({ row }) => (
            <AirtableBadge variant="amber">{String(row.original.status ?? '')}</AirtableBadge>
          ),
        },
        {
          accessorKey: 'created_at',
          header: isRtl ? 'التاريخ' : 'Created At',
          cell: ({ row }) =>
            row.original.created_at
              ? new Date(String(row.original.created_at)).toLocaleString()
              : '—',
        },
      ]
      if (canSales || canRefunds) {
        cols.push({
          accessorKey: 'total_amount',
          header: isRtl ? 'القيمة' : 'Amount',
          cell: ({ row }) =>
            `${row.original.total_amount ?? '0'} ${row.original.currency_code ?? ''}`,
        })
      }
      return cols
    }

    const sessionCols: ColumnDef<Record<string, unknown>, unknown>[] = [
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
      {
        accessorKey: 'opened_at',
        header: isRtl ? 'وقت الفتح' : 'Opened At',
        cell: ({ row }) =>
          row.original.opened_at ? new Date(String(row.original.opened_at)).toLocaleString() : '—',
      },
    ]
    if (canSales) {
      sessionCols.push({
        accessorKey: 'cash_sales_total',
        header: isRtl ? 'مبيعات نقدية' : 'Cash Sales',
        cell: ({ row }) => String(row.original.cash_sales_total ?? '—'),
      })
    }
    if (canCashVar) {
      sessionCols.push(
        {
          accessorKey: 'expected_closing_cash',
          header: isRtl ? 'النقد المتوقع' : 'Expected Cash',
          cell: ({ row }) => String(row.original.expected_closing_cash ?? '—'),
        },
        {
          accessorKey: 'actual_closing_cash',
          header: isRtl ? 'النقد الفعلي' : 'Actual Cash',
          cell: ({ row }) => String(row.original.actual_closing_cash ?? '—'),
        },
        {
          accessorKey: 'cash_variance',
          header: isRtl ? 'الفرق' : 'Variance',
          cell: ({ row }) => String(row.original.cash_variance ?? '—'),
        },
      )
    }
    return sessionCols
  }, [resolvedSubView.key, canSales, canRefunds, canCashVar, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.pos.view" />
  }

  const s = summaryQ.data?.data
  const rawData = listQ.data?.data
  const salesSummary =
    resolvedSubView.key === 'sales-summary' &&
    rawData &&
    !Array.isArray(rawData) &&
    'by_branch' in rawData
      ? (rawData as PosSalesSummaryDTO)
      : null
  const paymentSummary =
    resolvedSubView.key === 'payment-summary' &&
    rawData &&
    !Array.isArray(rawData) &&
    'methods' in rawData
      ? (rawData as PosPaymentSummaryDTO)
      : null

  const rows = extractDashboardRows<Record<string, unknown>>(rawData)

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label={isRtl ? 'الأجهزة النشطة / الإجمالي' : 'Active Terminals'}
          value={s ? `${s.terminals.active_terminals} / ${s.terminals.total_terminals}` : '—'}
          icon={<MonitorCheck className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'جلسات مفتوحة / بانتظار الإغلاق' : 'Open / Closing Registers'}
          value={
            s
              ? `${s.register_sessions.open_register_sessions} / ${s.register_sessions.awaiting_close_sessions}`
              : '—'
          }
          icon={<Store className="h-4 w-4" />}
        />
        {canSales && (
          <MetricCard
            label={isRtl ? 'إجمالي المبيعات' : 'POS Net Sales'}
            value={
              s?.sales.total_sales !== null && s?.sales.total_sales !== undefined
                ? Number(s.sales.total_sales).toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })
                : '—'
            }
            unit={s?.sales.currency_code ?? ''}
            icon={<Wallet className="h-4 w-4" />}
          />
        )}
        {canRefunds && (
          <MetricCard
            label={isRtl ? 'المرتجعات' : 'POS Refunds'}
            value={
              s
                ? `${s.refunds.refund_count} (${Number(s.refunds.total_refund_amount ?? 0).toLocaleString()})`
                : '—'
            }
            icon={<RotateCcw className="h-4 w-4" />}
          />
        )}
        {canCashVar && (
          <MetricCard
            label={isRtl ? 'صافي فروقات الدرج' : 'Net Cash Variance'}
            value={
              s?.register_sessions.net_cash_variance !== null &&
              s?.register_sessions.net_cash_variance !== undefined
                ? Number(s.register_sessions.net_cash_variance).toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })
                : '0'
            }
            unit={s?.sales.currency_code ?? ''}
            icon={<RotateCcw className="h-4 w-4" />}
          />
        )}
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

      {!resolvedSubView.perm ? (
        <DashboardDeniedCard permission="dashboard.pos.terminals.view" />
      ) : resolvedSubView.key === 'sales-summary' ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle as="h2" className="text-sm font-semibold">
              {isRtl ? 'ملخص مبيعات نقاط البيع حسب الفرع' : 'POS Sales Summary by Branch'}
            </CardTitle>
            {salesSummary && (
              <AirtableBadge variant="slate">
                {salesSummary.currency_code ?? ''} ({salesSummary.currency_conversion_status})
              </AirtableBadge>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-xs text-muted-foreground">
              {isRtl ? 'صافي المبيعات المحول:' : 'Total Converted Net Sales:'}{' '}
              <strong className="font-mono text-sm text-foreground">
                {salesSummary?.total_net_sales ?? '—'} {salesSummary?.currency_code ?? ''}
              </strong>
            </div>
            <DashboardHorizontalBarChart
              items={(salesSummary?.by_branch ?? []).map((b) => ({
                id: b.branch_id,
                label: b.branch_name,
                sublabel: `${b.invoice_count} ${isRtl ? 'فاتورة' : 'invoices'}`,
                value: Number(b.net_sales),
                formattedValue: Number(b.net_sales).toLocaleString(undefined, {
                  maximumFractionDigits: 2,
                }),
              }))}
            />
          </CardContent>
        </Card>
      ) : resolvedSubView.key === 'payment-summary' ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle as="h2" className="text-sm font-semibold">
              {isRtl ? 'توزيع وسائل الدفع' : 'Payment Method Distribution'}
            </CardTitle>
            {paymentSummary?.currency_code && (
              <AirtableBadge variant="blue">{paymentSummary.currency_code}</AirtableBadge>
            )}
          </CardHeader>
          <CardContent>
            <DashboardHorizontalBarChart
              items={(paymentSummary?.methods ?? []).map((m) => ({
                id: m.payment_method,
                label: m.payment_method,
                sublabel: `${m.transaction_count} tx`,
                value: Number(m.total_amount),
                formattedValue: `${Number(m.total_amount).toLocaleString(undefined, {
                  maximumFractionDigits: 2,
                })} ${paymentSummary?.currency_code ?? ''}`,
              }))}
            />
          </CardContent>
        </Card>
      ) : (
        <DashboardDataTable
          columns={columns}
          data={rows}
          isLoading={listQ.isLoading}
          isFetching={listQ.isFetching}
          error={listQ.error}
          onRetry={() => void listQ.refetch()}
          pagination={listQ.data?.pagination}
          onPageChange={setPage}
        />
      )}
    </div>
  )
}
