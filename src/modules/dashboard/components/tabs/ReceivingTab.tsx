import type { ColumnDef } from '@tanstack/react-table'
import { AlertTriangle, CheckCircle2, ClipboardCheck, Truck } from 'lucide-react'
import { useMemo } from 'react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { MetricCard } from '@/components/design-system/MetricCard'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { extractDashboardRows, useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type {
  DashboardAuthorizationMetadata,
  ReceivingInspectionRowDTO,
  ReceivingLineBreakdownDTO,
  ReceivingPendingRowDTO,
  ReceivingSummaryDTO,
  ReceivingSupplierVarianceRowDTO,
} from '../../types/dashboard.types'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type RecSubView = 'pending' | 'history' | 'discrepancies' | 'inspection' | 'supplier-variance'

export function ReceivingTab({ authMeta }: { authMeta: DashboardAuthorizationMetadata }) {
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

  const canView = authMeta.permissions['dashboard.receiving.view']
  const canPending = authMeta.permissions['dashboard.receiving.pending.view']
  const canHistory = authMeta.permissions['dashboard.receiving.history.view']
  const canDiscrepancies = authMeta.permissions['dashboard.receiving.discrepancies.view']
  const canInspection = authMeta.permissions['dashboard.receiving.inspection.view']
  const canPpv = authMeta.permissions['dashboard.purchasing.price_variance.view']

  const subViewConfigs: Array<{
    key: RecSubView
    path: string
    perm: boolean
    en: string
    ar: string
  }> = useMemo(
    () => [
      {
        key: 'pending',
        path: '/api/dashboard/receiving/pending',
        perm: canPending,
        en: 'Pending',
        ar: 'بانتظار الاستلام',
      },
      {
        key: 'history',
        path: '/api/dashboard/receiving/history',
        perm: canHistory,
        en: 'History',
        ar: 'سجل الاستلام',
      },
      {
        key: 'discrepancies',
        path: '/api/dashboard/receiving/discrepancies',
        perm: canDiscrepancies,
        en: 'Discrepancies',
        ar: 'الفروقات',
      },
      {
        key: 'inspection',
        path: '/api/dashboard/receiving/inspection',
        perm: canInspection,
        en: 'Inspection',
        ar: 'الفحص النوعي',
      },
      {
        key: 'supplier-variance',
        path: '/api/dashboard/receiving/supplier-variance',
        perm: canDiscrepancies,
        en: 'Supplier Variance',
        ar: 'فروقات الموردين',
      },
    ],
    [canPending, canHistory, canDiscrepancies, canInspection],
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

  const summaryQ = useDashboardQuery<ReceivingSummaryDTO>(
    ['dashboard', 'receiving', 'summary'],
    '/api/dashboard/receiving/summary',
    {
      branch_id: branchId || undefined,
      warehouse_id: warehouseId || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
    },
    canView,
  )

  const listQ = useDashboardQuery<
    | ReceivingPendingRowDTO[]
    | ReceivingLineBreakdownDTO[]
    | ReceivingInspectionRowDTO[]
    | ReceivingSupplierVarianceRowDTO[]
  >(
    ['dashboard', 'receiving', resolvedSubView.key],
    resolvedSubView.path,
    filters,
    canView && resolvedSubView.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, unknown>, unknown>[]>(() => {
    if (resolvedSubView.key === 'pending') {
      return [
        { accessorKey: 'po_number', header: isRtl ? 'أمر الشراء' : 'PO Number' },
        { accessorKey: 'supplier_name', header: isRtl ? 'المورد' : 'Supplier' },
        { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
        { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
        { accessorKey: 'ordered_quantity', header: isRtl ? 'مطلوب' : 'Ordered' },
        { accessorKey: 'received_quantity', header: isRtl ? 'مستلم' : 'Received' },
        { accessorKey: 'remaining_quantity', header: isRtl ? 'المتبقي' : 'Remaining' },
        {
          accessorKey: 'expected_delivery_date',
          header: isRtl ? 'الموعد المتوقع' : 'Expected Date',
          cell: ({ row }) => String(row.original.expected_delivery_date ?? '—'),
        },
      ]
    }
    if (resolvedSubView.key === 'inspection') {
      return [
        { accessorKey: 'receipt_number', header: isRtl ? 'رقم الاستلام' : 'Receipt #' },
        { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
        { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
        { accessorKey: 'inspector_name', header: isRtl ? 'المفتش' : 'Inspector' },
        { accessorKey: 'inspection_date', header: isRtl ? 'التاريخ' : 'Date' },
        {
          accessorKey: 'status',
          header: isRtl ? 'حالة الفحص' : 'Inspection',
          cell: ({ row }) => (
            <AirtableBadge variant="amber">{String(row.original.status ?? '')}</AirtableBadge>
          ),
        },
        { accessorKey: 'inspected_quantity', header: isRtl ? 'مفحوص' : 'Inspected' },
        { accessorKey: 'accepted_quantity', header: isRtl ? 'مقبول' : 'Accepted' },
        { accessorKey: 'rejected_quantity', header: isRtl ? 'مرفوض' : 'Rejected' },
        { accessorKey: 'damaged_quantity', header: isRtl ? 'تالف' : 'Damaged' },
      ]
    }
    if (resolvedSubView.key === 'supplier-variance') {
      const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
        { accessorKey: 'supplier_name', header: isRtl ? 'المورد' : 'Supplier' },
        { accessorKey: 'receipt_count', header: isRtl ? 'الاستلامات' : 'Receipts' },
        { accessorKey: 'received_quantity', header: isRtl ? 'المستلم' : 'Received' },
        { accessorKey: 'accepted_quantity', header: isRtl ? 'المقبول' : 'Accepted' },
        { accessorKey: 'rejected_quantity', header: isRtl ? 'مرفوض' : 'Rejected' },
        { accessorKey: 'damaged_quantity', header: isRtl ? 'تالف' : 'Damaged' },
        {
          accessorKey: 'acceptance_rate_percent',
          header: isRtl ? 'نسبة القبول %' : 'Acceptance %',
          cell: ({ row }) => `${row.original.acceptance_rate_percent ?? 100}%`,
        },
      ]
      if (canPpv) {
        cols.push({
          accessorKey: 'net_price_variance_amount',
          header: isRtl ? 'صافي فرق السعر' : 'Net Price Variance',
          cell: ({ row }) => String(row.original.net_price_variance_amount ?? '0'),
        })
      }
      return cols
    }

    const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
      { accessorKey: 'receipt_number', header: isRtl ? 'رقم الإذن' : 'Receipt #' },
      { accessorKey: 'po_number', header: isRtl ? 'أمر الشراء' : 'PO #' },
      { accessorKey: 'supplier_name', header: isRtl ? 'المورد' : 'Supplier' },
      { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
      { accessorKey: 'received_date', header: isRtl ? 'تاريخ الاستلام' : 'Date' },
      { accessorKey: 'ordered_quantity', header: isRtl ? 'مطلوب' : 'Ordered' },
      { accessorKey: 'received_quantity', header: isRtl ? 'مستلم' : 'Received' },
      { accessorKey: 'accepted_quantity', header: isRtl ? 'مقبول' : 'Accepted' },
      { accessorKey: 'rejected_quantity', header: isRtl ? 'مرفوض' : 'Rejected' },
      { accessorKey: 'damaged_quantity', header: isRtl ? 'تالف' : 'Damaged' },
      { accessorKey: 'remaining_quantity', header: isRtl ? 'متبقي' : 'Remaining' },
    ]
    if (canPpv) {
      cols.push({
        accessorKey: 'price_variance_amount',
        header: isRtl ? 'فرق السعر' : 'Price Variance',
        cell: ({ row }) => String(row.original.price_variance_amount ?? '0'),
      })
    }
    return cols
  }, [resolvedSubView.key, canPpv, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.receiving.view" />
  }

  const s = summaryQ.data?.data
  const rows = extractDashboardRows<Record<string, unknown>>(listQ.data?.data)

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={isRtl ? 'بنود بانتظار الاستلام' : 'Awaiting PO Lines'}
          value={
            s
              ? `${s.awaiting_po_lines} (${Number(s.awaiting_remaining_units).toLocaleString()} u)`
              : '—'
          }
          icon={<Truck className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'إجمالي الإذونات / المرحلة' : 'Receipts (Posted / Total)'}
          value={s ? `${s.posted_receipts} / ${s.total_receipts}` : '—'}
          icon={<ClipboardCheck className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'كميات مقبولة' : 'Accepted Qty'}
          value={s ? Number(s.total_accepted_quantity).toLocaleString() : '—'}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'مرفوض / تالف / حجر' : 'Rejected / Damaged / Quarantine'}
          value={
            s
              ? `${Number(s.total_rejected_quantity)} / ${Number(s.total_damaged_quantity)} / ${Number(s.total_quarantine_quantity)}`
              : '—'
          }
          icon={<AlertTriangle className="h-4 w-4" />}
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
          pagination={listQ.data?.pagination}
          onPageChange={setPage}
        />
      ) : (
        <DashboardDeniedCard permission="dashboard.receiving.pending.view" />
      )}
    </div>
  )
}
