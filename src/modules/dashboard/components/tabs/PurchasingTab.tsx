import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ShoppingCart, Clock, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MetricCard } from '@/components/design-system/MetricCard'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type { DashboardAuthorizationMetadata } from '../../types/dashboard.types'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type PoSubView = 'orders' | 'pending-approval' | 'overdue' | 'supplier-performance' | 'price-variance'

export function PurchasingTab({
  authMeta,
}: {
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()
  const { branchId, warehouseId, dateFrom, dateTo, search, page, pageSize, setPage } =
    useDashboardFilterStore()
  const [subView, setSubView] = useState<PoSubView>('orders')

  const canView = authMeta.permissions['dashboard.purchasing.view']
  const canOrders = authMeta.permissions['dashboard.purchasing.orders.view']
  const canApprovals = authMeta.permissions['dashboard.purchasing.approvals.view']
  const canOverdue = authMeta.permissions['dashboard.purchasing.overdue.view']
  const canSuppliers = authMeta.permissions['dashboard.purchasing.supplier_performance.view']
  const canPpv = authMeta.permissions['dashboard.purchasing.price_variance.view']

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
    ['dashboard', 'purchasing', 'summary'],
    '/api/dashboard/purchasing/summary',
    filters,
    canView,
  )

  const endpointMap: Record<PoSubView, { path: string; perm: boolean }> = {
    orders: { path: '/api/dashboard/purchasing/orders', perm: canOrders },
    'pending-approval': { path: '/api/dashboard/purchasing/pending-approval', perm: canApprovals },
    overdue: { path: '/api/dashboard/purchasing/overdue', perm: canOverdue },
    'supplier-performance': { path: '/api/dashboard/purchasing/supplier-performance', perm: canSuppliers },
    'price-variance': { path: '/api/dashboard/purchasing/price-variance', perm: canPpv },
  }
  const activeCfg = endpointMap[subView]

  const listQ = useDashboardQuery<{ items?: Array<Record<string, any>> } | Array<Record<string, any>>>(
    ['dashboard', 'purchasing', subView],
    activeCfg.path,
    filters,
    canView && activeCfg.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, any>, unknown>[]>(() => {
    if (subView === 'supplier-performance') {
      const cols: ColumnDef<Record<string, any>, unknown>[] = [
        { accessorKey: 'supplier_name', header: isRtl ? 'المورد' : 'Supplier' },
        { accessorKey: 'po_count', header: isRtl ? 'عدد الأوامر' : 'PO Count' },
        { accessorKey: 'on_time_rate', header: isRtl ? 'التزام الموعد %' : 'On-Time %' },
      ]
      if (canPpv) {
        cols.push({
          accessorKey: 'net_price_variance',
          header: isRtl ? 'صافي فرق السعر' : 'Net Price Variance',
        })
      }
      return cols
    }
    if (subView === 'price-variance') {
      return [
        { accessorKey: 'supplier_name', header: isRtl ? 'المورد' : 'Supplier' },
        { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
        { accessorKey: 'po_price_base', header: isRtl ? 'سعر الأمر' : 'PO Price' },
        { accessorKey: 'actual_price_base', header: isRtl ? 'السعر الفعلي' : 'Actual Price' },
        { accessorKey: 'variance_total_amount', header: isRtl ? 'إجمالي الفرق' : 'Variance' },
      ]
    }
    const cols: ColumnDef<Record<string, any>, unknown>[] = [
      { accessorKey: 'po_number', header: isRtl ? 'رقم الأمر' : 'PO Number' },
      { accessorKey: 'supplier_name', header: isRtl ? 'المورد' : 'Supplier' },
      {
        accessorKey: 'status',
        header: isRtl ? 'الحالة' : 'Status',
        cell: ({ row }) => (
          <AirtableBadge variant="purple">
            {String(row.original.status ?? '')}
          </AirtableBadge>
        ),
      },
      { accessorKey: 'order_date', header: isRtl ? 'تاريخ الأمر' : 'Order Date' },
      { accessorKey: 'expected_delivery_date', header: isRtl ? 'التسليم المتوقع' : 'Expected Delivery' },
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
  }, [subView, canOrders, canPpv, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.purchasing.view" />
  }

  const s = summaryQ.data?.data ?? {}
  const rows = Array.isArray(listQ.data?.data)
    ? listQ.data!.data
    : (listQ.data?.data?.items ?? [])

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          label={isRtl ? 'بانتظار الاعتماد' : 'Pending Approval POs'}
          value={Number(s.pending_approval_count ?? 0)}
          icon={<Clock className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'بانتظار التوريد' : 'Awaiting Delivery'}
          value={Number(s.awaiting_delivery_count ?? 0)}
          icon={<ShoppingCart className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'أوامر متأخرة' : 'Overdue POs'}
          value={Number(s.overdue_count ?? 0)}
          icon={<AlertCircle className="h-4 w-4" />}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {canOrders && (
          <Button size="sm" variant={subView === 'orders' ? 'default' : 'outline'} onClick={() => setSubView('orders')}>
            {isRtl ? 'كل الأوامر' : 'All Orders'}
          </Button>
        )}
        {canApprovals && (
          <Button size="sm" variant={subView === 'pending-approval' ? 'default' : 'outline'} onClick={() => setSubView('pending-approval')}>
            {isRtl ? 'بانتظار الاعتماد' : 'Pending Approval'}
          </Button>
        )}
        {canOverdue && (
          <Button size="sm" variant={subView === 'overdue' ? 'default' : 'outline'} onClick={() => setSubView('overdue')}>
            {isRtl ? 'متأخرة' : 'Overdue'}
          </Button>
        )}
        {canSuppliers && (
          <Button size="sm" variant={subView === 'supplier-performance' ? 'default' : 'outline'} onClick={() => setSubView('supplier-performance')}>
            {isRtl ? 'أداء الموردين' : 'Suppliers'}
          </Button>
        )}
        {canPpv && (
          <Button size="sm" variant={subView === 'price-variance' ? 'default' : 'outline'} onClick={() => setSubView('price-variance')}>
            {isRtl ? 'فروقات الأسعار' : 'Price Variance'}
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
        <DashboardDeniedCard permission="dashboard.purchasing.orders.view" />
      )}
    </div>
  )
}
