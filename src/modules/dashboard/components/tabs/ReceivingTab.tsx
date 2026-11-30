import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { Truck, AlertTriangle, ClipboardCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MetricCard } from '@/components/design-system/MetricCard'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type { DashboardAuthorizationMetadata } from '../../types/dashboard.types'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type RecSubView = 'pending' | 'history' | 'discrepancies' | 'inspection'

export function ReceivingTab({
  authMeta,
}: {
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()
  const { branchId, warehouseId, dateFrom, dateTo, search, page, pageSize, setPage } =
    useDashboardFilterStore()
  const [subView, setSubView] = useState<RecSubView>('pending')

  const canView = authMeta.permissions['dashboard.receiving.view']
  const canPending = authMeta.permissions['dashboard.receiving.pending.view']
  const canHistory = authMeta.permissions['dashboard.receiving.history.view']
  const canDiscrepancies = authMeta.permissions['dashboard.receiving.discrepancies.view']
  const canInspection = authMeta.permissions['dashboard.receiving.inspection.view']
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
    ['dashboard', 'receiving', 'summary'],
    '/api/dashboard/receiving/summary',
    filters,
    canView,
  )

  const cfg: Record<RecSubView, { path: string; perm: boolean }> = {
    pending: { path: '/api/dashboard/receiving/pending', perm: canPending },
    history: { path: '/api/dashboard/receiving/history', perm: canHistory },
    discrepancies: { path: '/api/dashboard/receiving/discrepancies', perm: canDiscrepancies },
    inspection: { path: '/api/dashboard/receiving/inspection', perm: canInspection },
  }
  const activeCfg = cfg[subView]

  const listQ = useDashboardQuery<{ items?: Array<Record<string, any>> } | Array<Record<string, any>>>(
    ['dashboard', 'receiving', subView],
    activeCfg.path,
    filters,
    canView && activeCfg.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, any>, unknown>[]>(() => {
    if (subView === 'pending') {
      return [
        { accessorKey: 'po_number', header: isRtl ? 'أمر الشراء' : 'PO Number' },
        { accessorKey: 'supplier_name', header: isRtl ? 'المورد' : 'Supplier' },
        { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
        { accessorKey: 'expected_delivery_date', header: isRtl ? 'الموعد المتوقع' : 'Expected Date' },
        { accessorKey: 'remaining_quantity', header: isRtl ? 'المتبقي للاستلام' : 'Remaining Qty' },
      ]
    }
    if (subView === 'inspection') {
      return [
        { accessorKey: 'receipt_number', header: isRtl ? 'رقم الاستلام' : 'Receipt #' },
        { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
        {
          accessorKey: 'inspection_status',
          header: isRtl ? 'حالة الفحص' : 'Inspection',
          cell: ({ row }) => (
            <AirtableBadge variant="amber">
              {String(row.original.inspection_status ?? 'PENDING')}
            </AirtableBadge>
          ),
        },
        { accessorKey: 'received_base_quantity', header: isRtl ? 'المستلم' : 'Received Qty' },
      ]
    }
    const cols: ColumnDef<Record<string, any>, unknown>[] = [
      { accessorKey: 'receipt_number', header: isRtl ? 'رقم الإذن' : 'Receipt #' },
      { accessorKey: 'po_number', header: isRtl ? 'أمر الشراء' : 'PO Number' },
      { accessorKey: 'supplier_name', header: isRtl ? 'المورد' : 'Supplier' },
      { accessorKey: 'received_date', header: isRtl ? 'تاريخ الاستلام' : 'Received Date' },
      { accessorKey: 'accepted_base_quantity', header: isRtl ? 'المقبول' : 'Accepted' },
      { accessorKey: 'damaged_base_quantity', header: isRtl ? 'تالف' : 'Damaged' },
    ]
    if (canPpv) {
      cols.push({
        accessorKey: 'price_variance_amount',
        header: isRtl ? 'فرق السعر' : 'Price Variance',
        cell: ({ row }) => row.original.price_variance_amount ?? '0',
      })
    }
    return cols
  }, [subView, canPpv, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.receiving.view" />
  }

  const s = summaryQ.data?.data ?? {}
  const rows = Array.isArray(listQ.data?.data)
    ? listQ.data!.data
    : (listQ.data?.data?.items ?? [])

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          label={isRtl ? 'بانتظار الاستلام' : 'Pending Receipts'}
          value={Number(s.pending_receipts_count ?? 0)}
          icon={<Truck className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'فروقات وتلفيات الاستلام' : 'Discrepancy Lines'}
          value={Number(s.discrepancy_lines_count ?? 0)}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'قيد الفحص النوعي' : 'Pending Inspection'}
          value={Number(s.inspection_required_count ?? 0)}
          icon={<ClipboardCheck className="h-4 w-4" />}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {canPending && (
          <Button size="sm" variant={subView === 'pending' ? 'default' : 'outline'} onClick={() => setSubView('pending')}>
            {isRtl ? 'بانتظار الاستلام' : 'Pending'}
          </Button>
        )}
        {canHistory && (
          <Button size="sm" variant={subView === 'history' ? 'default' : 'outline'} onClick={() => setSubView('history')}>
            {isRtl ? 'سجل الاستلام' : 'History'}
          </Button>
        )}
        {canDiscrepancies && (
          <Button size="sm" variant={subView === 'discrepancies' ? 'default' : 'outline'} onClick={() => setSubView('discrepancies')}>
            {isRtl ? 'الفروقات' : 'Discrepancies'}
          </Button>
        )}
        {canInspection && (
          <Button size="sm" variant={subView === 'inspection' ? 'default' : 'outline'} onClick={() => setSubView('inspection')}>
            {isRtl ? 'الفحص النوعي' : 'Inspection'}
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
        <DashboardDeniedCard permission="dashboard.receiving.pending.view" />
      )}
    </div>
  )
}
