import type { ColumnDef } from '@tanstack/react-table'
import { AlertTriangle, Boxes, Layers, PackageX, ShieldAlert, Truck } from 'lucide-react'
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
  InventoryByWarehouseRowDTO,
  InventoryIntegrityResponseDTO,
  InventorySummaryDTO,
  InventoryValuationResponseDTO,
} from '../../types/dashboard.types'
import { DashboardHorizontalBarChart } from '../charts/DashboardSvgCharts'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type InvSubView =
  | 'balances'
  | 'low-stock'
  | 'out-of-stock'
  | 'valuation'
  | 'incoming'
  | 'reserved'
  | 'damaged'
  | 'movements'
  | 'by-warehouse'
  | 'by-location'
  | 'slow-moving'
  | 'integrity'

export function InventoryTab({ authMeta }: { authMeta: DashboardAuthorizationMetadata }) {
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

  const canView = authMeta.permissions['dashboard.inventory.view']
  const canBalances = authMeta.permissions['dashboard.inventory.balances.view']
  const canLowStock = authMeta.permissions['dashboard.inventory.low_stock.view']
  const canOutStock = authMeta.permissions['dashboard.inventory.out_of_stock.view']
  const canValuation = authMeta.permissions['dashboard.inventory.valuation.view']
  const canIncoming = authMeta.permissions['dashboard.inventory.incoming.view']
  const canReserved = authMeta.permissions['dashboard.inventory.reserved.view']
  const canDamaged = authMeta.permissions['dashboard.inventory.damaged.view']
  const canMovements = authMeta.permissions['dashboard.inventory.movements.view']
  const canLocations = authMeta.permissions['dashboard.inventory.locations.view']
  const canIntegrity = authMeta.permissions['dashboard.inventory.integrity.view']

  const subViewConfigs: Array<{
    key: InvSubView
    path: string
    perm: boolean
    en: string
    ar: string
  }> = useMemo(
    () => [
      {
        key: 'balances',
        path: '/api/dashboard/inventory/balances',
        perm: canBalances,
        en: 'Balances',
        ar: 'الأرصدة',
      },
      {
        key: 'low-stock',
        path: '/api/dashboard/inventory/low-stock',
        perm: canLowStock,
        en: 'Low Stock',
        ar: 'نقص المخزون',
      },
      {
        key: 'out-of-stock',
        path: '/api/dashboard/inventory/out-of-stock',
        perm: canOutStock,
        en: 'Out of Stock',
        ar: 'نافد',
      },
      {
        key: 'valuation',
        path: '/api/dashboard/inventory/valuation',
        perm: canValuation,
        en: 'Valuation',
        ar: 'التقييم',
      },
      {
        key: 'incoming',
        path: '/api/dashboard/inventory/incoming',
        perm: canIncoming,
        en: 'Incoming',
        ar: 'الوارد',
      },
      {
        key: 'reserved',
        path: '/api/dashboard/inventory/reserved',
        perm: canReserved,
        en: 'Reserved',
        ar: 'المحجوز',
      },
      {
        key: 'damaged',
        path: '/api/dashboard/inventory/damaged',
        perm: canDamaged,
        en: 'Damaged / Restricted',
        ar: 'التالف والمقيد',
      },
      {
        key: 'movements',
        path: '/api/dashboard/inventory/movements',
        perm: canMovements,
        en: 'Movements',
        ar: 'الحركات',
      },
      {
        key: 'by-warehouse',
        path: '/api/dashboard/inventory/by-warehouse',
        perm: canLocations,
        en: 'By Warehouse',
        ar: 'حسب المخزن',
      },
      {
        key: 'by-location',
        path: '/api/dashboard/inventory/by-location',
        perm: canLocations,
        en: 'By Location',
        ar: 'حسب الموقع',
      },
      {
        key: 'slow-moving',
        path: '/api/dashboard/inventory/slow-moving',
        perm: canBalances,
        en: 'Slow Moving',
        ar: 'بطيئة الحركة',
      },
      {
        key: 'integrity',
        path: '/api/dashboard/inventory/integrity',
        perm: canIntegrity,
        en: 'Integrity Alerts',
        ar: 'تدقيق السلامة',
      },
    ],
    [
      canBalances,
      canLowStock,
      canOutStock,
      canValuation,
      canIncoming,
      canReserved,
      canDamaged,
      canMovements,
      canLocations,
      canIntegrity,
    ],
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

  const summaryQ = useDashboardQuery<InventorySummaryDTO>(
    ['dashboard', 'inventory', 'summary'],
    '/api/dashboard/inventory/summary',
    { branch_id: branchId || undefined, warehouse_id: warehouseId || undefined },
    canView,
  )

  const listQ = useDashboardQuery<
    | InventoryValuationResponseDTO
    | InventoryIntegrityResponseDTO
    | InventoryByWarehouseRowDTO[]
    | Record<string, unknown>[]
  >(
    ['dashboard', 'inventory', resolvedSubView.key],
    resolvedSubView.path,
    filters,
    canView && resolvedSubView.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, unknown>, unknown>[]>(() => {
    switch (resolvedSubView.key) {
      case 'movements': {
        const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
          {
            accessorKey: 'transaction_date',
            header: isRtl ? 'التاريخ' : 'Date',
            cell: ({ row }) =>
              row.original.transaction_date
                ? new Date(String(row.original.transaction_date)).toLocaleString()
                : '—',
          },
          { accessorKey: 'transaction_number', header: isRtl ? 'رقم الحركة' : 'Tx #' },
          {
            accessorKey: 'transaction_type',
            header: isRtl ? 'النوع' : 'Type',
            cell: ({ row }) => (
              <AirtableBadge variant="slate">
                {String(row.original.transaction_type ?? '')}
              </AirtableBadge>
            ),
          },
          { accessorKey: 'inventory_code', header: 'SKU' },
          { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
          { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
          { accessorKey: 'quantity_in', header: isRtl ? 'وارد' : 'In' },
          { accessorKey: 'quantity_out', header: isRtl ? 'صادر' : 'Out' },
          { accessorKey: 'quantity_after', header: isRtl ? 'بعد' : 'After' },
        ]
        if (canValuation) {
          cols.push({
            accessorKey: 'valuation_amount',
            header: isRtl ? 'القيمة' : 'Valuation',
            cell: ({ row }) => String(row.original.valuation_amount ?? '—'),
          })
        }
        return cols
      }

      case 'incoming':
        return [
          { accessorKey: 'po_number', header: isRtl ? 'أمر الشراء' : 'PO #' },
          { accessorKey: 'supplier_name', header: isRtl ? 'المورد' : 'Supplier' },
          { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
          { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
          { accessorKey: 'ordered_quantity', header: isRtl ? 'مطلوب' : 'Ordered' },
          { accessorKey: 'received_quantity', header: isRtl ? 'مستلم' : 'Received' },
          { accessorKey: 'remaining_quantity', header: isRtl ? 'الوارد المتبقي' : 'Incoming Qty' },
          {
            accessorKey: 'expected_delivery_date',
            header: isRtl ? 'التسليم المتوقع' : 'Expected Date',
            cell: ({ row }) => String(row.original.expected_delivery_date ?? '—'),
          },
        ]

      case 'reserved':
        return [
          { accessorKey: 'reservation_number', header: isRtl ? 'رقم الحجز' : 'Reservation #' },
          { accessorKey: 'reference_type', header: isRtl ? 'المرجع' : 'Ref Type' },
          { accessorKey: 'inventory_code', header: 'SKU' },
          { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
          { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
          { accessorKey: 'net_reserved_quantity', header: isRtl ? 'صافي المحجوز' : 'Net Reserved' },
          {
            accessorKey: 'status',
            header: isRtl ? 'الحالة' : 'Status',
            cell: ({ row }) => (
              <AirtableBadge variant="amber">{String(row.original.status ?? '')}</AirtableBadge>
            ),
          },
          {
            accessorKey: 'expires_at',
            header: isRtl ? 'ينتهي في' : 'Expires At',
            cell: ({ row }) =>
              row.original.expires_at
                ? new Date(String(row.original.expires_at)).toLocaleDateString()
                : '—',
          },
        ]

      case 'damaged': {
        const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
          { accessorKey: 'inventory_code', header: 'SKU' },
          { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
          { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
          {
            accessorKey: 'stock_status',
            header: isRtl ? 'الحالة' : 'Status',
            cell: ({ row }) => (
              <AirtableBadge variant="rose">
                {String(row.original.stock_status ?? '')}
              </AirtableBadge>
            ),
          },
          {
            accessorKey: 'location_code',
            header: isRtl ? 'الموقع' : 'Location',
            cell: ({ row }) => String(row.original.location_code ?? '—'),
          },
          { accessorKey: 'quantity_on_hand', header: isRtl ? 'الكمية' : 'Quantity' },
        ]
        if (canValuation) {
          cols.push({
            accessorKey: 'valuation_amount',
            header: isRtl ? 'القيمة' : 'Valuation',
            cell: ({ row }) => String(row.original.valuation_amount ?? '—'),
          })
        }
        return cols
      }

      case 'by-warehouse': {
        const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
          { accessorKey: 'warehouse_code', header: isRtl ? 'الكود' : 'Code' },
          { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
          { accessorKey: 'branch_name', header: isRtl ? 'الفرع' : 'Branch' },
          { accessorKey: 'sku_count', header: isRtl ? 'عدد الأصناف' : 'SKUs' },
          { accessorKey: 'on_hand_quantity', header: isRtl ? 'الفعلي' : 'On Hand' },
          { accessorKey: 'available_quantity', header: isRtl ? 'المتاح' : 'Available' },
          { accessorKey: 'reserved_quantity', header: isRtl ? 'المحجوز' : 'Reserved' },
          { accessorKey: 'restricted_quantity', header: isRtl ? 'المقيد' : 'Restricted' },
        ]
        if (canValuation) {
          cols.push({
            accessorKey: 'valuation_amount',
            header: isRtl ? 'التقييم' : 'Valuation',
            cell: ({ row }) => String(row.original.valuation_amount ?? '—'),
          })
        }
        return cols
      }

      case 'by-location':
        return [
          { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
          {
            accessorKey: 'zone_name',
            header: isRtl ? 'المنطقة' : 'Zone',
            cell: ({ row }) => String(row.original.zone_name ?? '—'),
          },
          { accessorKey: 'location_code', header: isRtl ? 'الموقع' : 'Location' },
          { accessorKey: 'sku_count', header: isRtl ? 'عدد الأصناف' : 'SKUs' },
          { accessorKey: 'on_hand_quantity', header: isRtl ? 'الفعلي' : 'On Hand' },
          { accessorKey: 'available_quantity', header: isRtl ? 'المتاح' : 'Available' },
          { accessorKey: 'reserved_quantity', header: isRtl ? 'المحجوز' : 'Reserved' },
        ]

      case 'slow-moving': {
        const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
          { accessorKey: 'inventory_code', header: 'SKU' },
          { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
          { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
          { accessorKey: 'available_quantity', header: isRtl ? 'المتاح' : 'Available' },
          { accessorKey: 'outbound_quantity', header: isRtl ? 'الصادر' : 'Outbound (60d)' },
        ]
        if (canValuation) {
          cols.push({
            accessorKey: 'valuation_amount',
            header: isRtl ? 'القيمة' : 'Valuation',
            cell: ({ row }) => String(row.original.valuation_amount ?? '—'),
          })
        }
        return cols
      }

      case 'integrity':
        return [
          {
            accessorKey: 'issue_type',
            header: isRtl ? 'نوع المشكلة' : 'Issue Type',
            cell: ({ row }) => (
              <AirtableBadge variant={row.original.severity === 'CRITICAL' ? 'rose' : 'amber'} dot>
                {String(row.original.issue_type ?? '')}
              </AirtableBadge>
            ),
          },
          { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
          {
            accessorKey: 'inventory_code',
            header: 'SKU',
            cell: ({ row }) => String(row.original.inventory_code ?? '—'),
          },
          { accessorKey: 'recorded_on_hand', header: isRtl ? 'الرصيد المسجل' : 'Recorded On Hand' },
          { accessorKey: 'discrepancy_quantity', header: isRtl ? 'الفرق' : 'Discrepancy' },
          { accessorKey: 'reference_id', header: isRtl ? 'المرجع' : 'Reference' },
          {
            accessorKey: 'detected_at',
            header: isRtl ? 'وقت الاكتشاف' : 'Detected At',
            cell: ({ row }) =>
              row.original.detected_at
                ? new Date(String(row.original.detected_at)).toLocaleString()
                : '—',
          },
        ]

      default: {
        const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
          { accessorKey: 'sku', header: 'SKU' },
          { accessorKey: 'product_name', header: isRtl ? 'الصنف' : 'Product' },
          { accessorKey: 'warehouse_name', header: isRtl ? 'المخزن' : 'Warehouse' },
          { accessorKey: 'on_hand_quantity', header: isRtl ? 'الفعلي' : 'On Hand' },
          { accessorKey: 'available_quantity', header: isRtl ? 'المتاح' : 'Available' },
          { accessorKey: 'reserved_quantity', header: isRtl ? 'محجوز' : 'Reserved' },
          {
            accessorKey: 'effective_reorder_point',
            header: isRtl ? 'حد إعادة الطلب' : 'Reorder Point',
          },
          {
            accessorKey: 'reorder_policy_source',
            header: isRtl ? 'مصدر السياسة' : 'Policy',
            cell: ({ row }) => (
              <AirtableBadge variant="slate">
                {String(row.original.reorder_policy_source ?? 'UNCONFIGURED')}
              </AirtableBadge>
            ),
          },
        ]
        if (canValuation) {
          cols.push(
            {
              accessorKey: 'unit_cost',
              header: isRtl ? 'تكلفة الوحدة' : 'Unit Cost',
              cell: ({ row }) => String(row.original.unit_cost ?? '—'),
            },
            {
              accessorKey: 'valuation_amount',
              header: isRtl ? 'القيمة الإجمالية' : 'Valuation',
              cell: ({ row }) => String(row.original.valuation_amount ?? '—'),
            },
          )
        }
        return cols
      }
    }
  }, [resolvedSubView.key, canValuation, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.inventory.view" />
  }

  const s = summaryQ.data?.data
  const rawData = listQ.data?.data
  const valuationMeta =
    resolvedSubView.key === 'valuation' &&
    rawData &&
    !Array.isArray(rawData) &&
    'valuation_method' in rawData
      ? (rawData as InventoryValuationResponseDTO)
      : null
  const integrityMeta =
    resolvedSubView.key === 'integrity' && rawData && !Array.isArray(rawData) && 'issues' in rawData
      ? (rawData as InventoryIntegrityResponseDTO)
      : null

  const rows: Record<string, unknown>[] = integrityMeta
    ? (integrityMeta.issues as unknown as Record<string, unknown>[])
    : extractDashboardRows<Record<string, unknown>>(rawData)

  const restrictedTotal = s
    ? Number(s.damaged_quantity) +
      Number(s.quarantined_quantity) +
      Number(s.expired_quantity) +
      Number(s.blocked_quantity)
    : 0

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <MetricCard
          label={isRtl ? 'إجمالي الفعلي' : 'Total On Hand'}
          value={s ? Number(s.total_on_hand).toLocaleString() : '—'}
          icon={<Boxes className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'المتاح للبيع' : 'Available Qty'}
          value={s ? Number(s.available_quantity).toLocaleString() : '—'}
          icon={<Boxes className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'محجوز / مقيد' : 'Reserved / Restricted'}
          value={
            s
              ? `${Number(s.reserved_quantity).toLocaleString()} / ${restrictedTotal.toLocaleString()}`
              : '—'
          }
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'نقص / نفاد' : 'Low / Out of Stock'}
          value={s ? `${s.low_stock_count} / ${s.out_of_stock_count}` : '—'}
          icon={
            s && s.out_of_stock_count > 0 ? (
              <PackageX className="h-4 w-4" />
            ) : (
              <AlertTriangle className="h-4 w-4" />
            )
          }
        />
        <MetricCard
          label={isRtl ? 'وارد قيد التوريد' : 'Incoming Stock'}
          value={s ? Number(s.incoming_quantity).toLocaleString() : '—'}
          icon={<Truck className="h-4 w-4" />}
        />
        {canValuation && (
          <MetricCard
            label={isRtl ? 'إجمالي التقييم' : 'Total Valuation'}
            value={
              s?.total_valuation !== null && s?.total_valuation !== undefined
                ? Number(s.total_valuation).toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })
                : '—'
            }
            unit={s?.currency_code ?? ''}
            icon={<Layers className="h-4 w-4" />}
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

      {valuationMeta && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card/60 px-4 py-2.5 text-xs">
          <span>
            {isRtl ? 'طريقة التقييم:' : 'Valuation Method:'}{' '}
            <strong className="font-mono">{valuationMeta.valuation_method}</strong>
          </span>
          <span className="text-muted-foreground">
            {isRtl ? 'كمية بدون تكلفة:' : 'Unvalued Qty:'}{' '}
            <strong className="font-mono text-foreground">
              {valuationMeta.unvalued_quantity ?? '0'}
            </strong>{' '}
            ({valuationMeta.currency_code ?? '—'})
          </span>
        </div>
      )}

      {integrityMeta && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs">
          <span>
            {isRtl
              ? `إجمالي مشاكل سلامة المخزون: ${integrityMeta.total_issues}`
              : `Total Integrity Issues: ${integrityMeta.total_issues}`}
          </span>
          <AirtableBadge variant={integrityMeta.critical_count > 0 ? 'rose' : 'amber'}>
            {isRtl
              ? `حرجة: ${integrityMeta.critical_count}`
              : `Critical: ${integrityMeta.critical_count}`}
          </AirtableBadge>
        </div>
      )}

      {resolvedSubView.key === 'by-warehouse' && Array.isArray(rawData) && rawData.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle as="h2" className="text-xs font-semibold text-muted-foreground">
              {isRtl ? 'توزيع المخزون المتاح عبر المخازن' : 'Available Stock by Warehouse'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <DashboardHorizontalBarChart
              items={(rawData as InventoryByWarehouseRowDTO[]).map((w) => ({
                id: w.warehouse_id,
                label: w.warehouse_name,
                sublabel: w.branch_name,
                value: Number(w.available_quantity),
                formattedValue: Number(w.available_quantity).toLocaleString(),
                badge: `${w.sku_count} SKUs`,
              }))}
            />
          </CardContent>
        </Card>
      )}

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
          emptyEn={
            resolvedSubView.key === 'integrity'
              ? 'No negative stock balances or reconciliation anomalies detected.'
              : undefined
          }
          emptyAr={
            resolvedSubView.key === 'integrity'
              ? 'لا توجد أرصدة سالبة أو فروقات تسوية حالياً.'
              : undefined
          }
        />
      ) : (
        <DashboardDeniedCard permission="dashboard.inventory.balances.view" />
      )}
    </div>
  )
}
