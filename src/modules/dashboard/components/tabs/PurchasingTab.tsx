import type { ColumnDef } from '@tanstack/react-table'
import { AlertCircle, Clock, ShoppingCart, Wallet } from 'lucide-react'
import { useMemo } from 'react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { MetricCard } from '@/components/design-system/MetricCard'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { extractDashboardRows, useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type {
  DashboardAuthorizationMetadata,
  PurchaseOrderSummaryRowDTO,
  PurchasePriceVarianceRowDTO,
  PurchasingLeadTimeRowDTO,
  PurchasingSummaryDTO,
  SupplierPerformanceRowDTO,
} from '../../types/dashboard.types'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type PoSubView =
  | 'orders'
  | 'pending-approval'
  | 'awaiting-delivery'
  | 'partially-received'
  | 'overdue'
  | 'supplier-performance'
  | 'price-variance'
  | 'lead-time'

export function PurchasingTab({ authMeta }: { authMeta: DashboardAuthorizationMetadata }) {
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

  const canView = authMeta.permissions['dashboard.purchasing.view']
  const canOrders = authMeta.permissions['dashboard.purchasing.orders.view']
  const canApprovals = authMeta.permissions['dashboard.purchasing.approvals.view']
  const canOverdue = authMeta.permissions['dashboard.purchasing.overdue.view']
  const canSuppliers = authMeta.permissions['dashboard.purchasing.supplier_performance.view']
  const canPpv = authMeta.permissions['dashboard.purchasing.price_variance.view']

  const subViewConfigs: Array<{
    key: PoSubView
    path: string
    perm: boolean
    en: string
    ar: string
  }> = useMemo(
    () => [
      {
        key: 'orders',
        path: '/api/dashboard/purchasing/orders',
        perm: canOrders,
        en: 'All Orders',
        ar: 'كل الأوامر',
      },
      {
        key: 'pending-approval',
        path: '/api/dashboard/purchasing/pending-approval',
        perm: canApprovals,
        en: 'Pending Approval',
        ar: 'بانتظار الاعتماد',
      },
      {
        key: 'awaiting-delivery',
        path: '/api/dashboard/purchasing/awaiting-delivery',
        perm: canOrders,
        en: 'Awaiting Delivery',
        ar: 'بانتظار التوريد',
      },
      {
        key: 'partially-received',
        path: '/api/dashboard/purchasing/partially-received',
        perm: canOrders,
        en: 'Partially Received',
        ar: 'مستلم جزئياً',
      },
      {
        key: 'overdue',
        path: '/api/dashboard/purchasing/overdue',
        perm: canOverdue,
        en: 'Overdue',
        ar: 'متأخرة',
      },
      {
        key: 'supplier-performance',
        path: '/api/dashboard/purchasing/supplier-performance',
        perm: canSuppliers,
        en: 'Supplier Performance',
        ar: 'أداء الموردين',
      },
      {
        key: 'price-variance',
        path: '/api/dashboard/purchasing/price-variance',
        perm: canPpv,
        en: 'Price Variance',
        ar: 'فروقات الأسعار',
      },
      {
        key: 'lead-time',
        path: '/api/dashboard/purchasing/lead-time',
        perm: canSuppliers,
        en: 'Delivery Lead Times',
        ar: 'أزمنة التوريد',
      },
    ],
    [canOrders, canApprovals, canOverdue, canSuppliers, canPpv],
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

  const summaryQ = useDashboardQuery<PurchasingSummaryDTO>(
    ['dashboard', 'purchasing', 'summary'],
    '/api/dashboard/purchasing/summary',
    {
      branch_id: branchId || undefined,
      warehouse_id: warehouseId || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
    },
    canView,
  )

  const listQ = useDashboardQuery<
    | PurchaseOrderSummaryRowDTO[]
    | SupplierPerformanceRowDTO[]
    | PurchasePriceVarianceRowDTO[]
    | PurchasingLeadTimeRowDTO[]
  >(
    ['dashboard', 'purchasing', resolvedSubView.key],
    resolvedSubView.path,
    filters,
    canView && resolvedSubView.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, unknown>, unknown>[]>(() => {
    if (resolvedSubView.key === 'supplier-performance') {
      const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
        { accessorKey: 'supplier_code', header: isRtl ? 'الكود' : 'Code' },
        { accessorKey: 'supplier_name', header: isRtl ? 'المورد' : 'Supplier' },
        { accessorKey: 'total_orders', header: isRtl ? 'الأوامر' : 'Orders' },
        { accessorKey: 'total_receipts', header: isRtl ? 'الاستلامات' : 'Receipts' },
        {
          accessorKey: 'on_time_delivery_rate_percent',
          header: isRtl ? 'الالتزام بالموعد %' : 'On-Time %',
          cell: ({ row }) =>
            row.original.on_time_delivery_rate_percent !== null &&
            row.original.on_time_delivery_rate_percent !== undefined
              ? `${row.original.on_time_delivery_rate_percent}%`
              : '—',
        },
        {
          accessorKey: 'damage_rejection_rate_percent',
          header: isRtl ? 'نسبة التلف/الرفض %' : 'Defect %',
          cell: ({ row }) => `${row.original.damage_rejection_rate_percent ?? 0}%`,
        },
        {
          accessorKey: 'evaluation_score',
          header: isRtl ? 'التقييم' : 'Score',
          cell: ({ row }) => String(row.original.evaluation_score ?? '—'),
        },
      ]
      if (canPpv) {
        cols.push({
          accessorKey: 'net_price_variance',
          header: isRtl ? 'صافي فرق السعر' : 'Net Price Variance',
          cell: ({ row }) => String(row.original.net_price_variance ?? '0'),
        })
      }
      return cols
    }

    if (resolvedSubView.key === 'price-variance') {
      return [
        { accessorKey: 'po_number', header: isRtl ? 'رقم الأمر' : 'PO #' },
        { accessorKey: 'receipt_number', header: isRtl ? 'رقم الاستلام' : 'Receipt #' },
        { accessorKey: 'supplier_name', header: isRtl ? 'المورد' : 'Supplier' },
        { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
        { accessorKey: 'po_price_base', header: isRtl ? 'سعر الأمر' : 'PO Price' },
        { accessorKey: 'actual_price_base', header: isRtl ? 'السعر الفعلي' : 'Actual Price' },
        { accessorKey: 'variance_total_amount', header: isRtl ? 'إجمالي الفرق' : 'Variance' },
        {
          accessorKey: 'variance_percent',
          header: isRtl ? 'النسبة %' : 'Var %',
          cell: ({ row }) => `${row.original.variance_percent ?? 0}%`,
        },
      ]
    }

    if (resolvedSubView.key === 'lead-time') {
      return [
        { accessorKey: 'supplier_name', header: isRtl ? 'المورد' : 'Supplier' },
        { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
        { accessorKey: 'receipt_count', header: isRtl ? 'عدد الاستلامات' : 'Receipts' },
        { accessorKey: 'avg_lead_time_days', header: isRtl ? 'المتوسط (يوم)' : 'Avg (days)' },
        { accessorKey: 'min_lead_time_days', header: isRtl ? 'الأدنى (يوم)' : 'Min (days)' },
        { accessorKey: 'max_lead_time_days', header: isRtl ? 'الأقصى (يوم)' : 'Max (days)' },
      ]
    }

    const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
      { accessorKey: 'po_number', header: isRtl ? 'رقم الأمر' : 'PO Number' },
      { accessorKey: 'supplier_name', header: isRtl ? 'المورد' : 'Supplier' },
      {
        accessorKey: 'destination_warehouse_name',
        header: isRtl ? 'المخزن الوجهة' : 'Destination',
      },
      {
        accessorKey: 'approval_status',
        header: isRtl ? 'حالة الاعتماد' : 'Approval',
        cell: ({ row }) => (
          <AirtableBadge variant="slate">
            {String(row.original.approval_status ?? '')}
          </AirtableBadge>
        ),
      },
      {
        accessorKey: 'receiving_status',
        header: isRtl ? 'حالة التوريد' : 'Receiving',
        cell: ({ row }) => (
          <AirtableBadge variant="purple">
            {String(row.original.receiving_status ?? '')}
          </AirtableBadge>
        ),
      },
      { accessorKey: 'ordered_quantity', header: isRtl ? 'المطلوب' : 'Ordered' },
      { accessorKey: 'received_quantity', header: isRtl ? 'المستلم' : 'Received' },
      { accessorKey: 'remaining_quantity', header: isRtl ? 'المتبقي' : 'Remaining' },
      {
        accessorKey: 'expected_delivery_date',
        header: isRtl ? 'التسليم المتوقع' : 'Expected Date',
        cell: ({ row }) => String(row.original.expected_delivery_date ?? '—'),
      },
    ]
    if (canOrders) {
      cols.push({
        accessorKey: 'grand_total',
        header: isRtl ? 'الإجمالي' : 'Total',
        cell: ({ row }) =>
          row.original.grand_total !== null && row.original.grand_total !== undefined
            ? `${row.original.grand_total} ${row.original.currency_code ?? ''}`
            : '—',
      })
    }
    return cols
  }, [resolvedSubView.key, canOrders, canPpv, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.purchasing.view" />
  }

  const s = summaryQ.data?.data
  const rows = extractDashboardRows<Record<string, unknown>>(listQ.data?.data)

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label={isRtl ? 'إجمالي الأوامر' : 'Total Orders'}
          value={s ? s.total_orders.toLocaleString() : '—'}
          icon={<ShoppingCart className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'بانتظار الاعتماد' : 'Pending Approval'}
          value={s ? s.pending_approval.toLocaleString() : '—'}
          icon={<Clock className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'بانتظار التوريد / جزئي' : 'Approved / Partial'}
          value={s ? `${s.approved} / ${s.partially_received}` : '—'}
          icon={<ShoppingCart className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'أوامر متأخرة' : 'Overdue POs'}
          value={s ? s.overdue.toLocaleString() : '—'}
          icon={<AlertCircle className="h-4 w-4" />}
        />
        {canOrders && (
          <MetricCard
            label={isRtl ? 'إجمالي الالتزامات المفتوحة' : 'Open Committed Value'}
            value={
              s?.total_committed_amount !== null && s?.total_committed_amount !== undefined
                ? Number(s.total_committed_amount).toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })
                : '—'
            }
            unit={s?.currency_code ?? ''}
            icon={<Wallet className="h-4 w-4" />}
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

      {resolvedSubView.perm ? (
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
      ) : (
        <DashboardDeniedCard permission="dashboard.purchasing.orders.view" />
      )}
    </div>
  )
}
