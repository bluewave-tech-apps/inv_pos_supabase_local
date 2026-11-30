import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { ArrowLeftRight, Truck, AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MetricCard } from '@/components/design-system/MetricCard'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type { DashboardAuthorizationMetadata } from '../../types/dashboard.types'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type TrSubView = 'pending' | 'in-transit' | 'partial-receiving' | 'exceptions' | 'history'

export function TransfersTab({
  authMeta,
}: {
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()
  const { branchId, warehouseId, dateFrom, dateTo, search, page, pageSize, setPage } =
    useDashboardFilterStore()
  const [subView, setSubView] = useState<TrSubView>('in-transit')

  const canView = authMeta.permissions['dashboard.transfers.view']
  const canPending = authMeta.permissions['dashboard.transfers.pending.view']
  const canInTransit = authMeta.permissions['dashboard.transfers.in_transit.view']
  const canReceiving = authMeta.permissions['dashboard.transfers.receiving.view']
  const canExceptions = authMeta.permissions['dashboard.transfers.exceptions.view']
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
    ['dashboard', 'transfers', 'summary'],
    '/api/dashboard/transfers/summary',
    filters,
    canView,
  )

  const cfg: Record<TrSubView, { path: string; perm: boolean }> = {
    pending: { path: '/api/dashboard/transfers/pending', perm: canPending },
    'in-transit': { path: '/api/dashboard/transfers/in-transit', perm: canInTransit },
    'partial-receiving': { path: '/api/dashboard/transfers/partial-receiving', perm: canReceiving },
    exceptions: { path: '/api/dashboard/transfers/exceptions', perm: canExceptions },
    history: { path: '/api/dashboard/transfers/history', perm: canView },
  }
  const activeCfg = cfg[subView]

  const listQ = useDashboardQuery<{ items?: Array<Record<string, any>> } | Array<Record<string, any>>>(
    ['dashboard', 'transfers', subView],
    activeCfg.path,
    filters,
    canView && activeCfg.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, any>, unknown>[]>(() => {
    if (subView === 'exceptions') {
      const cols: ColumnDef<Record<string, any>, unknown>[] = [
        { accessorKey: 'transfer_number', header: isRtl ? 'رقم التحويل' : 'Transfer #' },
        { accessorKey: 'exception_type', header: isRtl ? 'نوع الاستثناء' : 'Exception Type' },
        { accessorKey: 'status', header: isRtl ? 'الحالة' : 'Status' },
        { accessorKey: 'reported_quantity', header: isRtl ? 'الكمية المتأثرة' : 'Qty Affected' },
      ]
      if (canValuation) {
        cols.push({
          accessorKey: 'loss_valuation',
          header: isRtl ? 'قيمة الفاقد' : 'Loss Valuation',
        })
      }
      return cols
    }
    const cols: ColumnDef<Record<string, any>, unknown>[] = [
      { accessorKey: 'transfer_reference', header: isRtl ? 'رقم التحويل' : 'Transfer #' },
      { accessorKey: 'source_warehouse_name', header: isRtl ? 'من مخزن' : 'Source' },
      { accessorKey: 'destination_warehouse_name', header: isRtl ? 'إلى مخزن' : 'Destination' },
      {
        accessorKey: 'transfer_status',
        header: isRtl ? 'الحالة' : 'Status',
        cell: ({ row }) => (
          <AirtableBadge variant="blue">
            {String(row.original.transfer_status ?? '')}
          </AirtableBadge>
        ),
      },
      { accessorKey: 'dispatched_quantity', header: isRtl ? 'المرسل' : 'Dispatched' },
      { accessorKey: 'received_quantity', header: isRtl ? 'المستلم' : 'Received' },
      { accessorKey: 'remaining_quantity', header: isRtl ? 'بالطريق' : 'In Transit' },
    ]
    if (canValuation) {
      cols.push({
        accessorKey: 'valuation_amount',
        header: isRtl ? 'القيمة' : 'Valuation',
        cell: ({ row }) => row.original.valuation_amount ?? '—',
      })
    }
    return cols
  }, [subView, canValuation, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.transfers.view" />
  }

  const s = summaryQ.data?.data ?? {}
  const rows = Array.isArray(listQ.data?.data)
    ? listQ.data!.data
    : (listQ.data?.data?.items ?? [])

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          label={isRtl ? 'تحويلات قيد الانتظار' : 'Pending Transfers'}
          value={Number(s.pending_count ?? 0)}
          icon={<ArrowLeftRight className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'بالطريق حالياً' : 'Currently In Transit'}
          value={Number(s.in_transit_count ?? 0)}
          icon={<Truck className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'استثناءات التحويل' : 'Transfer Exceptions'}
          value={Number(s.exceptions_count ?? 0)}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {canPending && (
          <Button size="sm" variant={subView === 'pending' ? 'default' : 'outline'} onClick={() => setSubView('pending')}>
            {isRtl ? 'قيد الانتظار' : 'Pending'}
          </Button>
        )}
        {canInTransit && (
          <Button size="sm" variant={subView === 'in-transit' ? 'default' : 'outline'} onClick={() => setSubView('in-transit')}>
            {isRtl ? 'بالطريق' : 'In Transit'}
          </Button>
        )}
        {canReceiving && (
          <Button size="sm" variant={subView === 'partial-receiving' ? 'default' : 'outline'} onClick={() => setSubView('partial-receiving')}>
            {isRtl ? 'استلام جزئي' : 'Partial Receiving'}
          </Button>
        )}
        {canExceptions && (
          <Button size="sm" variant={subView === 'exceptions' ? 'default' : 'outline'} onClick={() => setSubView('exceptions')}>
            {isRtl ? 'الاستثناءات' : 'Exceptions'}
          </Button>
        )}
        <Button size="sm" variant={subView === 'history' ? 'default' : 'outline'} onClick={() => setSubView('history')}>
          {isRtl ? 'السجل' : 'History'}
        </Button>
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
        <DashboardDeniedCard permission="dashboard.transfers.in_transit.view" />
      )}
    </div>
  )
}
