import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { Boxes, AlertTriangle, PackageX, Layers } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MetricCard } from '@/components/design-system/MetricCard'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type { DashboardAuthorizationMetadata } from '../../types/dashboard.types'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type InvSubView = 'balances' | 'low-stock' | 'out-of-stock' | 'incoming' | 'movements' | 'integrity'

export function InventoryTab({
  authMeta,
}: {
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()
  const { branchId, warehouseId, dateFrom, dateTo, search, page, pageSize, setPage } =
    useDashboardFilterStore()
  const [subView, setSubView] = useState<InvSubView>('balances')

  const canView = authMeta.permissions['dashboard.inventory.view']
  const canBalances = authMeta.permissions['dashboard.inventory.balances.view']
  const canLowStock = authMeta.permissions['dashboard.inventory.low_stock.view']
  const canOutStock = authMeta.permissions['dashboard.inventory.out_of_stock.view']
  const canValuation = authMeta.permissions['dashboard.inventory.valuation.view']
  const canIncoming = authMeta.permissions['dashboard.inventory.incoming.view']
  const canMovements = authMeta.permissions['dashboard.inventory.movements.view']
  const canIntegrity = authMeta.permissions['dashboard.inventory.integrity.view']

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
    ['dashboard', 'inventory', 'summary'],
    '/api/dashboard/inventory/summary',
    filters,
    canView,
  )

  const endpointMap: Record<InvSubView, { path: string; perm: boolean }> = {
    balances: { path: '/api/dashboard/inventory/balances', perm: canBalances },
    'low-stock': { path: '/api/dashboard/inventory/low-stock', perm: canLowStock },
    'out-of-stock': { path: '/api/dashboard/inventory/out-of-stock', perm: canOutStock },
    incoming: { path: '/api/dashboard/inventory/incoming', perm: canIncoming },
    movements: { path: '/api/dashboard/inventory/movements', perm: canMovements },
    integrity: { path: '/api/dashboard/inventory/integrity', perm: canIntegrity },
  }

  const activeCfg = endpointMap[subView]
  const listQ = useDashboardQuery<{ items?: Array<Record<string, any>> } | Array<Record<string, any>>>(
    ['dashboard', 'inventory', subView],
    activeCfg.path,
    filters,
    canView && activeCfg.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, any>, unknown>[]>(() => {
    if (subView === 'movements') {
      return [
        { accessorKey: 'transaction_date', header: isRtl ? 'التاريخ' : 'Date' },
        { accessorKey: 'sku', header: 'SKU' },
        { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
        { accessorKey: 'direction', header: isRtl ? 'الاتجاه' : 'Direction' },
        { accessorKey: 'quantity_in', header: isRtl ? 'وارد' : 'Qty In' },
        { accessorKey: 'quantity_out', header: isRtl ? 'صادر' : 'Qty Out' },
      ]
    }
    if (subView === 'incoming') {
      return [
        { accessorKey: 'po_number', header: isRtl ? 'أمر الشراء' : 'PO Number' },
        { accessorKey: 'sku', header: 'SKU' },
        { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
        { accessorKey: 'remaining_quantity', header: isRtl ? 'الكمية المنتظرة' : 'Incoming Qty' },
        { accessorKey: 'expected_delivery_date', header: isRtl ? 'التسليم المتوقع' : 'Expected Date' },
      ]
    }

    const cols: ColumnDef<Record<string, any>, unknown>[] = [
      { accessorKey: 'sku', header: 'SKU' },
      { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
      { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
      {
        accessorKey: 'stock_status',
        header: isRtl ? 'الحالة' : 'Status',
        cell: ({ row }) => (
          <AirtableBadge variant="blue">
            {String(row.original.stock_status ?? 'AVAILABLE')}
          </AirtableBadge>
        ),
      },
      { accessorKey: 'available_quantity', header: isRtl ? 'المتاح' : 'Available' },
      { accessorKey: 'reserved_quantity', header: isRtl ? 'محجوز' : 'Reserved' },
    ]
    if (canValuation) {
      cols.push(
        {
          accessorKey: 'unit_cost',
          header: isRtl ? 'تكلفة الوحدة' : 'Unit Cost',
          cell: ({ row }) => row.original.unit_cost ?? '—',
        },
        {
          accessorKey: 'total_valuation',
          header: isRtl ? 'القيمة الإجمالية' : 'Total Valuation',
          cell: ({ row }) => row.original.total_valuation ?? '—',
        },
      )
    }
    return cols
  }, [subView, canValuation, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.inventory.view" />
  }

  const s = summaryQ.data?.data ?? {}
  const rows: Array<Record<string, any>> = Array.isArray(listQ.data?.data)
    ? listQ.data!.data
    : (listQ.data?.data?.items ?? [])

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label={isRtl ? 'المتاح للبيع' : 'Available Quantity'}
          value={Number(s.available_quantity ?? 0).toLocaleString()}
          icon={<Boxes className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'أصناف منخفضة المخزون' : 'Low Stock Items'}
          value={Number(s.low_stock_count ?? 0)}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'نفاد المخزون' : 'Out of Stock'}
          value={Number(s.out_of_stock_count ?? 0)}
          icon={<PackageX className="h-4 w-4" />}
        />
        {canValuation && (
          <MetricCard
            label={isRtl ? 'إجمالي التقييم' : 'Total Valuation'}
            value={
              s.total_valuation !== null && s.total_valuation !== undefined
                ? Number(s.total_valuation).toLocaleString()
                : '—'
            }
            unit={s.currency_code ?? ''}
            icon={<Layers className="h-4 w-4" />}
          />
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {canBalances && (
          <Button
            size="sm"
            variant={subView === 'balances' ? 'default' : 'outline'}
            onClick={() => setSubView('balances')}
          >
            {isRtl ? 'الأرصدة' : 'Balances'}
          </Button>
        )}
        {canLowStock && (
          <Button
            size="sm"
            variant={subView === 'low-stock' ? 'default' : 'outline'}
            onClick={() => setSubView('low-stock')}
          >
            {isRtl ? 'نقص المخزون' : 'Low Stock'}
          </Button>
        )}
        {canOutStock && (
          <Button
            size="sm"
            variant={subView === 'out-of-stock' ? 'default' : 'outline'}
            onClick={() => setSubView('out-of-stock')}
          >
            {isRtl ? 'نافد' : 'Out of Stock'}
          </Button>
        )}
        {canIncoming && (
          <Button
            size="sm"
            variant={subView === 'incoming' ? 'default' : 'outline'}
            onClick={() => setSubView('incoming')}
          >
            {isRtl ? 'المخزون الوارد' : 'Incoming'}
          </Button>
        )}
        {canMovements && (
          <Button
            size="sm"
            variant={subView === 'movements' ? 'default' : 'outline'}
            onClick={() => setSubView('movements')}
          >
            {isRtl ? 'الحركات' : 'Movements'}
          </Button>
        )}
        {canIntegrity && (
          <Button
            size="sm"
            variant={subView === 'integrity' ? 'default' : 'outline'}
            onClick={() => setSubView('integrity')}
          >
            {isRtl ? 'تدقيق السلامة' : 'Integrity'}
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
        <DashboardDeniedCard permission="dashboard.inventory.balances.view" />
      )}
    </div>
  )
}
