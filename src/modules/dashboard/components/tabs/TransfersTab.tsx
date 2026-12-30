import type { ColumnDef } from '@tanstack/react-table'
import { AlertTriangle, ArrowLeftRight, PackageCheck, Truck } from 'lucide-react'
import { useMemo } from 'react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { MetricCard } from '@/components/design-system/MetricCard'
import { Button } from '@/components/ui/button'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { extractDashboardRows, useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type {
  DashboardAuthorizationMetadata,
  TransferExceptionRowDTO,
  TransfersSummaryDTO,
  WarehouseTransferRowDTO,
} from '../../types/dashboard.types'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type TrSubView =
  | 'pending'
  | 'awaiting-approval'
  | 'preparing'
  | 'in-transit'
  | 'partial-receiving'
  | 'exceptions'
  | 'history'

export function TransfersTab({ authMeta }: { authMeta: DashboardAuthorizationMetadata }) {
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

  const canView = authMeta.permissions['dashboard.transfers.view']
  const canPending = authMeta.permissions['dashboard.transfers.pending.view']
  const canInTransit = authMeta.permissions['dashboard.transfers.in_transit.view']
  const canReceiving = authMeta.permissions['dashboard.transfers.receiving.view']
  const canExceptions = authMeta.permissions['dashboard.transfers.exceptions.view']
  const canValuation = authMeta.permissions['dashboard.inventory.valuation.view']

  const subViewConfigs: Array<{
    key: TrSubView
    path: string
    perm: boolean
    en: string
    ar: string
  }> = useMemo(
    () => [
      {
        key: 'in-transit',
        path: '/api/dashboard/transfers/in-transit',
        perm: canInTransit,
        en: 'In Transit',
        ar: 'بالطريق',
      },
      {
        key: 'pending',
        path: '/api/dashboard/transfers/pending',
        perm: canPending,
        en: 'Pending',
        ar: 'قيد الانتظار',
      },
      {
        key: 'awaiting-approval',
        path: '/api/dashboard/transfers/awaiting-approval',
        perm: canPending,
        en: 'Awaiting Approval',
        ar: 'بانتظار الاعتماد',
      },
      {
        key: 'preparing',
        path: '/api/dashboard/transfers/preparing',
        perm: canPending,
        en: 'Preparing',
        ar: 'قيد التجهيز',
      },
      {
        key: 'partial-receiving',
        path: '/api/dashboard/transfers/partial-receiving',
        perm: canReceiving,
        en: 'Partial Receiving',
        ar: 'استلام جزئي',
      },
      {
        key: 'exceptions',
        path: '/api/dashboard/transfers/exceptions',
        perm: canExceptions,
        en: 'Exceptions',
        ar: 'الاستثناءات',
      },
      {
        key: 'history',
        path: '/api/dashboard/transfers/history',
        perm: canView,
        en: 'History',
        ar: 'السجل',
      },
    ],
    [canInTransit, canPending, canReceiving, canExceptions, canView],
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

  const summaryQ = useDashboardQuery<TransfersSummaryDTO>(
    ['dashboard', 'transfers', 'summary'],
    '/api/dashboard/transfers/summary',
    { branch_id: branchId || undefined, warehouse_id: warehouseId || undefined },
    canView,
  )

  const listQ = useDashboardQuery<WarehouseTransferRowDTO[] | TransferExceptionRowDTO[]>(
    ['dashboard', 'transfers', resolvedSubView.key],
    resolvedSubView.path,
    filters,
    canView && resolvedSubView.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, unknown>, unknown>[]>(() => {
    if (resolvedSubView.key === 'exceptions') {
      const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
        { accessorKey: 'exception_number', header: isRtl ? 'رقم الاستثناء' : 'Exception #' },
        { accessorKey: 'transfer_number', header: isRtl ? 'رقم التحويل' : 'Transfer #' },
        { accessorKey: 'source_warehouse_name', header: isRtl ? 'من مخزن' : 'Source' },
        { accessorKey: 'destination_warehouse_name', header: isRtl ? 'إلى مخزن' : 'Destination' },
        {
          accessorKey: 'status',
          header: isRtl ? 'الحالة' : 'Status',
          cell: ({ row }) => (
            <AirtableBadge variant="rose">{String(row.original.status ?? '')}</AirtableBadge>
          ),
        },
        { accessorKey: 'quantity_expected', header: isRtl ? 'متوقع' : 'Expected' },
        { accessorKey: 'quantity_actual', header: isRtl ? 'فعلي' : 'Actual' },
        { accessorKey: 'quantity_discrepancy', header: isRtl ? 'الفرق' : 'Discrepancy' },
      ]
      if (canValuation) {
        cols.push({
          accessorKey: 'loss_valuation',
          header: isRtl ? 'قيمة الفاقد' : 'Loss Valuation',
          cell: ({ row }) => String(row.original.loss_valuation ?? '—'),
        })
      }
      return cols
    }
    const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
      { accessorKey: 'transfer_reference', header: isRtl ? 'رقم التحويل' : 'Transfer #' },
      { accessorKey: 'source_warehouse_name', header: isRtl ? 'من مخزن' : 'Source' },
      { accessorKey: 'destination_warehouse_name', header: isRtl ? 'إلى مخزن' : 'Destination' },
      {
        accessorKey: 'transfer_status',
        header: isRtl ? 'الحالة' : 'Status',
        cell: ({ row }) => (
          <AirtableBadge variant="blue">{String(row.original.transfer_status ?? '')}</AirtableBadge>
        ),
      },
      { accessorKey: 'requested_quantity', header: isRtl ? 'المطلوب' : 'Requested' },
      { accessorKey: 'dispatched_quantity', header: isRtl ? 'المرسل' : 'Dispatched' },
      { accessorKey: 'received_quantity', header: isRtl ? 'المستلم' : 'Received' },
      { accessorKey: 'remaining_quantity', header: isRtl ? 'بالطريق' : 'In Transit' },
      {
        accessorKey: 'expected_arrival_date',
        header: isRtl ? 'الوصول المتوقع' : 'Expected Arrival',
        cell: ({ row }) =>
          row.original.expected_arrival_date
            ? new Date(String(row.original.expected_arrival_date)).toLocaleDateString()
            : '—',
      },
    ]
    if (canValuation) {
      cols.push({
        accessorKey: 'valuation_amount',
        header: isRtl ? 'القيمة' : 'Valuation',
        cell: ({ row }) => String(row.original.valuation_amount ?? '—'),
      })
    }
    return cols
  }, [resolvedSubView.key, canValuation, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.transfers.view" />
  }

  const s = summaryQ.data?.data
  const rows = extractDashboardRows<Record<string, unknown>>(listQ.data?.data)

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={isRtl ? 'انتظار / اعتماد / تجهيز' : 'Pending / Approval / Prep'}
          value={s ? `${s.pending_requests} / ${s.awaiting_approval} / ${s.preparing}` : '—'}
          icon={<ArrowLeftRight className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'بالطريق / استلام جزئي' : 'In Transit / Partial'}
          value={
            s
              ? `${s.in_transit} / ${s.partial_receiving} (${Number(s.total_in_transit_quantity).toLocaleString()} u)`
              : '—'
          }
          icon={<Truck className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'استثناءات مفتوحة' : 'Open Exceptions'}
          value={s ? s.open_exceptions.toLocaleString() : '—'}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <MetricCard
          label={
            canValuation
              ? isRtl
                ? 'قيمة المخزون بالطريق'
                : 'In-Transit Valuation'
              : isRtl
                ? 'التحويلات المكتملة'
                : 'Completed Transfers'
          }
          value={
            canValuation
              ? s?.total_in_transit_valuation !== null &&
                s?.total_in_transit_valuation !== undefined
                ? Number(s.total_in_transit_valuation).toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })
                : '—'
              : s
                ? s.completed.toLocaleString()
                : '—'
          }
          icon={<PackageCheck className="h-4 w-4" />}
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
        <DashboardDeniedCard permission="dashboard.transfers.in_transit.view" />
      )}
    </div>
  )
}
