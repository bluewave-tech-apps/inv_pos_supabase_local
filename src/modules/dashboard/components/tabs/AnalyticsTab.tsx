import type { ColumnDef } from '@tanstack/react-table'
import {
  CreditCard,
  Gauge,
  GitCompareArrows,
  PackageX,
  ReceiptText,
  Target,
  TrendingUp,
  Truck,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { MetricCard } from '@/components/design-system/MetricCard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDashboardAnalyticsQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type {
  CashVarianceTrendsAnalyticsDTO,
  DashboardAuthorizationMetadata,
  DaysOfInventoryAnalyticsDTO,
  DeadStockAnalyticsDTO,
  InventoryTurnoverAnalyticsDTO,
  InventoryValuationAnalyticsDTO,
  PaymentMixAnalyticsDTO,
  PurchasePriceVarianceAnalyticsDTO,
  ReceivingLeadTimeAnalyticsDTO,
  RefundRateAnalyticsDTO,
  SalesByBranchAnalyticsDTO,
  SalesByEmployeeAnalyticsDTO,
  SalesByTerminalAnalyticsDTO,
  StockAccuracyAnalyticsDTO,
  StockCountTrendsAnalyticsDTO,
  SupplierReliabilityAnalyticsDTO,
  TransferLeadTimeAnalyticsDTO,
} from '../../types/dashboard.types'
import { DashboardHorizontalBarChart, DashboardTrendChart } from '../charts/DashboardSvgCharts'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type AnalyticsCategory = 'inventory' | 'purchasing' | 'sales' | 'operations'

export function AnalyticsTab({ authMeta }: { authMeta: DashboardAuthorizationMetadata }) {
  const { isRtl } = useLanguage()
  const { branchId, warehouseId, dateFrom, dateTo, activeSubView, setActiveSubView } =
    useDashboardFilterStore()
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day')
  const [lookbackDays, setLookbackDays] = useState<number>(90)

  const canView = authMeta.permissions['dashboard.analytics.view']
  const canInv = authMeta.permissions['dashboard.analytics.inventory.view']
  const canPurchasing = authMeta.permissions['dashboard.analytics.purchasing.view']
  const canSuppliers = authMeta.permissions['dashboard.analytics.suppliers.view']
  const canSales = authMeta.permissions['dashboard.analytics.sales.view']
  const canAcc = authMeta.permissions['dashboard.analytics.stock_accuracy.view']
  const canFin = authMeta.permissions['dashboard.analytics.financial.view']

  const categoryConfigs: Array<{
    key: AnalyticsCategory
    perm: boolean
    en: string
    ar: string
  }> = useMemo(
    () => [
      { key: 'inventory', perm: canInv, en: 'Inventory Analytics', ar: 'تحليلات المخزون' },
      {
        key: 'purchasing',
        perm: canSuppliers || canPurchasing,
        en: 'Purchasing & Suppliers',
        ar: 'المشتريات والموردين',
      },
      { key: 'sales', perm: canSales && canFin, en: 'Sales & Cash', ar: 'المبيعات والنقدية' },
      {
        key: 'operations',
        perm: canAcc || canInv,
        en: 'Stock Count & Transfers',
        ar: 'الجرد والتحويلات',
      },
    ],
    [canInv, canSuppliers, canPurchasing, canSales, canFin, canAcc],
  )

  const activeCategory = useMemo(() => {
    const requested = categoryConfigs.find((c) => c.key === activeSubView)
    if (requested?.perm) return requested
    return categoryConfigs.find((c) => c.perm) ?? categoryConfigs[0]
  }, [categoryConfigs, activeSubView])

  const baseFilters = {
    branch_id: branchId || undefined,
    warehouse_id: warehouseId || undefined,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
  }
  const seriesFilters = { ...baseFilters, granularity }

  // 1. Inventory Category (4 endpoints, enabled ONLY when activeCategory === 'inventory')
  const isInvCat = canView && activeCategory.key === 'inventory'
  const valSeriesQ = useDashboardAnalyticsQuery<InventoryValuationAnalyticsDTO>(
    ['dashboard', 'analytics', 'inventory-valuation'],
    '/api/dashboard/analytics/inventory-valuation',
    seriesFilters,
    isInvCat && canInv && canFin,
  )
  const turnoverQ = useDashboardAnalyticsQuery<InventoryTurnoverAnalyticsDTO>(
    ['dashboard', 'analytics', 'inventory-turnover'],
    '/api/dashboard/analytics/inventory-turnover',
    baseFilters,
    isInvCat && canInv && canFin,
  )
  const doiQ = useDashboardAnalyticsQuery<DaysOfInventoryAnalyticsDTO>(
    ['dashboard', 'analytics', 'days-of-inventory'],
    '/api/dashboard/analytics/days-of-inventory',
    baseFilters,
    isInvCat && canInv,
  )
  const deadStockQ = useDashboardAnalyticsQuery<DeadStockAnalyticsDTO>(
    ['dashboard', 'analytics', 'dead-stock'],
    '/api/dashboard/analytics/dead-stock',
    { ...baseFilters, lookback_days: lookbackDays },
    isInvCat && canInv,
  )

  // 2. Purchasing & Suppliers Category (3 endpoints)
  const isPurCat = canView && activeCategory.key === 'purchasing'
  const supRelQ = useDashboardAnalyticsQuery<SupplierReliabilityAnalyticsDTO>(
    ['dashboard', 'analytics', 'supplier-reliability'],
    '/api/dashboard/analytics/supplier-reliability',
    baseFilters,
    isPurCat && canSuppliers,
  )
  const recvLeadQ = useDashboardAnalyticsQuery<ReceivingLeadTimeAnalyticsDTO>(
    ['dashboard', 'analytics', 'receiving-lead-time'],
    '/api/dashboard/analytics/receiving-lead-time',
    baseFilters,
    isPurCat && (canPurchasing || canSuppliers),
  )
  const ppvQ = useDashboardAnalyticsQuery<PurchasePriceVarianceAnalyticsDTO>(
    ['dashboard', 'analytics', 'purchase-price-variance'],
    '/api/dashboard/analytics/purchase-price-variance',
    seriesFilters,
    isPurCat && canPurchasing && canFin,
  )

  // 3. Sales & Cash Category (6 endpoints)
  const isSalesCat = canView && activeCategory.key === 'sales'
  const salesBranchQ = useDashboardAnalyticsQuery<SalesByBranchAnalyticsDTO>(
    ['dashboard', 'analytics', 'sales-by-branch'],
    '/api/dashboard/analytics/sales-by-branch',
    baseFilters,
    isSalesCat && canSales && canFin,
  )
  const salesTerminalQ = useDashboardAnalyticsQuery<SalesByTerminalAnalyticsDTO>(
    ['dashboard', 'analytics', 'sales-by-terminal'],
    '/api/dashboard/analytics/sales-by-terminal',
    baseFilters,
    isSalesCat && canSales && canFin,
  )
  const salesEmpQ = useDashboardAnalyticsQuery<SalesByEmployeeAnalyticsDTO>(
    ['dashboard', 'analytics', 'sales-by-employee'],
    '/api/dashboard/analytics/sales-by-employee',
    baseFilters,
    isSalesCat && canSales && canFin,
  )
  const refundRateQ = useDashboardAnalyticsQuery<RefundRateAnalyticsDTO>(
    ['dashboard', 'analytics', 'refund-rate'],
    '/api/dashboard/analytics/refund-rate',
    baseFilters,
    isSalesCat && canSales && canFin,
  )
  const paymentMixQ = useDashboardAnalyticsQuery<PaymentMixAnalyticsDTO>(
    ['dashboard', 'analytics', 'payment-mix'],
    '/api/dashboard/analytics/payment-mix',
    baseFilters,
    isSalesCat && canSales && canFin,
  )
  const cashVarQ = useDashboardAnalyticsQuery<CashVarianceTrendsAnalyticsDTO>(
    ['dashboard', 'analytics', 'cash-variance-trends'],
    '/api/dashboard/analytics/cash-variance-trends',
    seriesFilters,
    isSalesCat && canSales && canFin,
  )

  // 4. Stock Count & Transfers Category (3 endpoints)
  const isOpsCat = canView && activeCategory.key === 'operations'
  const accQ = useDashboardAnalyticsQuery<StockAccuracyAnalyticsDTO>(
    ['dashboard', 'analytics', 'stock-accuracy'],
    '/api/dashboard/analytics/stock-accuracy',
    baseFilters,
    isOpsCat && canAcc,
  )
  const scTrendsQ = useDashboardAnalyticsQuery<StockCountTrendsAnalyticsDTO>(
    ['dashboard', 'analytics', 'stock-count-trends'],
    '/api/dashboard/analytics/stock-count-trends',
    seriesFilters,
    isOpsCat && canAcc,
  )
  const transferLeadQ = useDashboardAnalyticsQuery<TransferLeadTimeAnalyticsDTO>(
    ['dashboard', 'analytics', 'transfer-lead-time'],
    '/api/dashboard/analytics/transfer-lead-time',
    baseFilters,
    isOpsCat && canInv,
  )

  const deadStockCols = useMemo<
    ColumnDef<DeadStockAnalyticsDTO['items'][number], unknown>[]
  >(() => {
    const cols: ColumnDef<DeadStockAnalyticsDTO['items'][number], unknown>[] = [
      { accessorKey: 'sku', header: 'SKU' },
      { accessorKey: 'productName', header: isRtl ? 'الصنف' : 'Product' },
      { accessorKey: 'warehouseName', header: isRtl ? 'المخزن' : 'Warehouse' },
      { accessorKey: 'availableQuantity', header: isRtl ? 'المتاح' : 'Available' },
      {
        accessorKey: 'lastOutboundAt',
        header: isRtl ? 'آخر صرف' : 'Last Outbound',
        cell: ({ row }) =>
          row.original.lastOutboundAt
            ? new Date(row.original.lastOutboundAt).toLocaleDateString()
            : isRtl
              ? 'لا يوجد'
              : 'Never',
      },
    ]
    if (canFin) {
      cols.push({
        accessorKey: 'deadStockValue',
        header: isRtl ? 'قيمة الراكد' : 'Dead Stock Value',
        cell: ({ row }) => row.original.deadStockValue ?? '—',
      })
    }
    return cols
  }, [canFin, isRtl])

  const transferCols = useMemo<ColumnDef<TransferLeadTimeAnalyticsDTO['items'][number], unknown>[]>(
    () => [
      { accessorKey: 'transferNumber', header: isRtl ? 'رقم التحويل' : 'Transfer #' },
      { accessorKey: 'sourceWarehouseName', header: isRtl ? 'من' : 'Source' },
      { accessorKey: 'destinationWarehouseName', header: isRtl ? 'إلى' : 'Destination' },
      {
        accessorKey: 'approvalToDispatchHours',
        header: isRtl ? 'اعتماد ← إرسال (س)' : 'Approve→Dispatch (h)',
        cell: ({ row }) => row.original.approvalToDispatchHours ?? '—',
      },
      {
        accessorKey: 'dispatchToReceiptHours',
        header: isRtl ? 'إرسال ← استلام (س)' : 'Dispatch→Receipt (h)',
        cell: ({ row }) => row.original.dispatchToReceiptHours ?? '—',
      },
      {
        accessorKey: 'slaBreached',
        header: 'SLA',
        cell: ({ row }) => (
          <AirtableBadge variant={row.original.slaBreached ? 'rose' : 'emerald'}>
            {row.original.slaBreached
              ? isRtl
                ? 'تجاوز'
                : 'Breached'
              : isRtl
                ? 'ضمن الحد'
                : 'On Time'}
          </AirtableBadge>
        ),
      },
    ],
    [isRtl],
  )

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.analytics.view" />
  }

  return (
    <div className="space-y-5">
      {/* Sub-tab navigation + Granularity / Lookback controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {categoryConfigs
            .filter((c) => c.perm)
            .map((c) => (
              <Button
                key={c.key}
                size="sm"
                variant={activeCategory.key === c.key ? 'default' : 'outline'}
                onClick={() => setActiveSubView(c.key)}
              >
                {isRtl ? c.ar : c.en}
              </Button>
            ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
            {(['day', 'week', 'month'] as const).map((g) => (
              <Button
                key={g}
                size="sm"
                variant={granularity === g ? 'default' : 'ghost'}
                onClick={() => setGranularity(g)}
                className="h-7 px-2.5 text-[11px]"
              >
                {g === 'day'
                  ? isRtl
                    ? 'يومي'
                    : 'Day'
                  : g === 'week'
                    ? isRtl
                      ? 'أسبوعي'
                      : 'Week'
                    : isRtl
                      ? 'شهري'
                      : 'Month'}
              </Button>
            ))}
          </div>

          {activeCategory.key === 'inventory' && (
            <div className="flex items-center gap-1 rounded-md border border-border p-0.5">
              {[30, 60, 90, 180].map((d) => (
                <Button
                  key={d}
                  size="sm"
                  variant={lookbackDays === d ? 'default' : 'ghost'}
                  onClick={() => setLookbackDays(d)}
                  className="h-7 px-2 text-[11px]"
                >
                  {d}d
                </Button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Category 1: Inventory Analytics */}
      {activeCategory.key === 'inventory' && canInv && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label={isRtl ? 'أيام تغطية المخزون' : 'Days of Inventory'}
              value={
                doiQ.data?.data?.daysOfInventory ??
                (doiQ.data?.data?.coverageStatus === 'NO_CONSUMPTION'
                  ? isRtl
                    ? 'لا يوجد استهلاك'
                    : 'No Consumption'
                  : '—')
              }
              icon={<Gauge className="h-4 w-4" />}
            />
            {canFin && (
              <MetricCard
                label={isRtl ? 'معدل دوران المخزون' : 'Inventory Turnover'}
                value={turnoverQ.data?.data?.turnoverRatio ?? '—'}
                icon={<TrendingUp className="h-4 w-4" />}
              />
            )}
            <MetricCard
              label={isRtl ? 'أصناف المخزون الراكد' : `Dead Stock (${lookbackDays}d)`}
              value={deadStockQ.data?.data?.summary.deadStockItemCount.toLocaleString() ?? '—'}
              icon={<PackageX className="h-4 w-4" />}
            />
            {canFin && (
              <MetricCard
                label={isRtl ? 'قيمة المخزون الراكد' : 'Dead Stock Value'}
                value={
                  deadStockQ.data?.data?.summary.totalDeadStockValue
                    ? Number(deadStockQ.data.data.summary.totalDeadStockValue).toLocaleString()
                    : '—'
                }
                unit={deadStockQ.data?.data?.currencyCode ?? ''}
                icon={<PackageX className="h-4 w-4" />}
              />
            )}
          </div>

          {canFin && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle as="h2" className="text-sm font-semibold">
                  {isRtl ? 'تطور قيمة المخزون التاريخي' : 'Historical Inventory Valuation Trend'}
                </CardTitle>
                {valSeriesQ.data?.data?.summary && (
                  <AirtableBadge variant="blue">
                    {valSeriesQ.data.data.summary.endValuation} {valSeriesQ.data.data.currencyCode}
                  </AirtableBadge>
                )}
              </CardHeader>
              <CardContent>
                <DashboardTrendChart
                  primaryLabel={isRtl ? 'إجمالي التقييم' : 'Inventory Valuation'}
                  unit={valSeriesQ.data?.data?.currencyCode ?? ''}
                  points={(valSeriesQ.data?.data?.series ?? []).map((p) => ({
                    label: p.bucketDate,
                    value: Number(p.totalValuation),
                  }))}
                />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle as="h2" className="text-sm font-semibold">
                {isRtl ? 'تفاصيل المخزون الراكد' : 'Dead Stock Items'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <DashboardDataTable
                columns={deadStockCols}
                data={deadStockQ.data?.data?.items ?? []}
                isLoading={deadStockQ.isLoading}
                isFetching={deadStockQ.isFetching}
                error={deadStockQ.error}
                onRetry={() => void deadStockQ.refetch()}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Category 2: Purchasing & Suppliers Analytics */}
      {activeCategory.key === 'purchasing' && (canSuppliers || canPurchasing) && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label={isRtl ? 'التزام الموردين بالموعد %' : 'On-Time Receipt %'}
              value={
                supRelQ.data?.data?.summary.onTimeReceiptPercent
                  ? `${supRelQ.data.data.summary.onTimeReceiptPercent}%`
                  : '—'
              }
              icon={<Truck className="h-4 w-4" />}
            />
            <MetricCard
              label={isRtl ? 'متوسط زمن التوريد (يوم)' : 'Avg Receiving Lead Time'}
              value={recvLeadQ.data?.data?.avgLeadTimeDays ?? '—'}
              unit="days"
              icon={<Gauge className="h-4 w-4" />}
            />
            <MetricCard
              label={isRtl ? 'الوسيط / P90 للتوريد' : 'Lead Time P50 / P90'}
              value={
                recvLeadQ.data?.data
                  ? `${recvLeadQ.data.data.p50LeadTimeDays ?? '—'} / ${recvLeadQ.data.data.p90LeadTimeDays ?? '—'}`
                  : '—'
              }
              icon={<Gauge className="h-4 w-4" />}
            />
            {canFin && (
              <MetricCard
                label={isRtl ? 'إجمالي فرق أسعار الشراء' : 'Net Purchase Price Variance'}
                value={ppvQ.data?.data?.totalVarianceAmount ?? '—'}
                unit={ppvQ.data?.data?.currencyCode ?? ''}
                icon={<TrendingUp className="h-4 w-4" />}
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {canSuppliers && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle as="h2" className="text-sm font-semibold">
                    {isRtl
                      ? 'موثوقية الموردين (نسبة القبول %)'
                      : 'Supplier Reliability (Acceptance %)'}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <DashboardHorizontalBarChart
                    items={(supRelQ.data?.data?.suppliers ?? []).map((s) => ({
                      id: s.supplierId,
                      label: s.supplierName,
                      sublabel: `${s.receiptCount} rec / ${s.poCount} PO`,
                      value: Number(s.acceptancePercent ?? 0),
                      formattedValue: s.acceptancePercent ? `${s.acceptancePercent}%` : '—',
                      badge: s.onTimeReceiptPercent
                        ? `On-Time ${s.onTimeReceiptPercent}%`
                        : undefined,
                    }))}
                  />
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="pb-3">
                <CardTitle as="h2" className="text-sm font-semibold">
                  {isRtl ? 'زمن التوريد حسب المورد' : 'Receiving Lead Time by Supplier'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DashboardHorizontalBarChart
                  items={(recvLeadQ.data?.data?.bySupplier ?? []).map((s) => ({
                    id: s.supplierId,
                    label: s.supplierName,
                    sublabel: `${s.receiptCount} receipts`,
                    value: Number(s.avgLeadTimeDays),
                    formattedValue: `${s.avgLeadTimeDays} d`,
                  }))}
                />
              </CardContent>
            </Card>
          </div>

          {canFin && canPurchasing && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle as="h2" className="text-sm font-semibold">
                  {isRtl ? 'اتجاه فروقات أسعار الشراء' : 'Purchase Price Variance Trend'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DashboardTrendChart
                  primaryLabel={isRtl ? 'فرق السعر' : 'Price Variance'}
                  unit={ppvQ.data?.data?.currencyCode ?? ''}
                  points={(ppvQ.data?.data?.series ?? []).map((p) => ({
                    label: p.bucketDate,
                    value: Number(p.totalVarianceAmount),
                  }))}
                />
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Category 3: Sales & Cash Analytics (6 Endpoints) */}
      {activeCategory.key === 'sales' && canSales && canFin && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label={isRtl ? 'صافي المبيعات المحول' : 'Converted Net Sales'}
              value={salesBranchQ.data?.data?.totalNetSales ?? '—'}
              unit={salesBranchQ.data?.data?.currencyCode ?? ''}
              icon={<TrendingUp className="h-4 w-4" />}
            />
            <MetricCard
              label={isRtl ? 'نسبة المرتجعات (القيمة)' : 'Refund Rate (Amount %)'}
              value={
                refundRateQ.data?.data?.refundAmountRatePercent
                  ? `${refundRateQ.data.data.refundAmountRatePercent}%`
                  : '—'
              }
              icon={<ReceiptText className="h-4 w-4" />}
            />
            <MetricCard
              label={isRtl ? 'إجمالي التحصيل' : 'Total Collected'}
              value={paymentMixQ.data?.data?.totalCollectedAmount ?? '—'}
              unit={paymentMixQ.data?.data?.currencyCode ?? ''}
              icon={<CreditCard className="h-4 w-4" />}
            />
            <MetricCard
              label={isRtl ? 'إجمالي القيمة المطلقة لفروقات النقد' : 'Total Abs Cash Variance'}
              value={cashVarQ.data?.data?.totalAbsCashVariance ?? '—'}
              unit={cashVarQ.data?.data?.currencyCode ?? ''}
              icon={<Gauge className="h-4 w-4" />}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle as="h2" className="text-sm font-semibold">
                  {isRtl ? 'المبيعات حسب الفرع' : 'Sales by Branch'}
                </CardTitle>
                <AirtableBadge variant="slate">
                  {salesBranchQ.data?.data?.currencyConversionStatus ?? '—'}
                </AirtableBadge>
              </CardHeader>
              <CardContent>
                <DashboardHorizontalBarChart
                  items={(salesBranchQ.data?.data?.branches ?? []).map((b) => ({
                    id: String(b.branchId),
                    label: b.branchName,
                    sublabel: `${b.invoiceCount} inv`,
                    value: Number(b.netSalesAmount ?? 0),
                    formattedValue:
                      b.netSalesAmount ??
                      b.byCurrency.map((c) => `${c.rawTotal} ${c.currencyCode}`).join(' + '),
                  }))}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle as="h2" className="text-sm font-semibold">
                  {isRtl ? 'توزيع وسائل الدفع' : 'Payment Method Mix'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DashboardHorizontalBarChart
                  items={(paymentMixQ.data?.data?.methods ?? []).map((m) => ({
                    id: m.paymentMethod,
                    label: m.paymentMethod,
                    sublabel: `${m.transactionCount} tx`,
                    value: Number(m.totalAmount ?? 0),
                    formattedValue:
                      m.totalAmount ??
                      m.byCurrency.map((c) => `${c.rawTotal} ${c.currencyCode}`).join(' + '),
                    sharePercent: m.sharePercent ? Number(m.sharePercent) : null,
                  }))}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle as="h2" className="text-sm font-semibold">
                  {isRtl ? 'المبيعات حسب نقطة البيع' : 'Sales by Terminal'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DashboardHorizontalBarChart
                  items={(salesTerminalQ.data?.data?.terminals ?? []).map((t) => ({
                    id: t.terminalId,
                    label: t.terminalName,
                    sublabel: t.terminalCode,
                    value: Number(t.netSalesAmount ?? 0),
                    formattedValue:
                      t.netSalesAmount ??
                      t.byCurrency.map((c) => `${c.rawTotal} ${c.currencyCode}`).join(' + '),
                  }))}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle as="h2" className="text-sm font-semibold">
                  {isRtl ? 'المبيعات حسب الموظف' : 'Sales by Employee'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DashboardHorizontalBarChart
                  items={(salesEmpQ.data?.data?.employees ?? []).map((e) => ({
                    id: String(e.employeeId),
                    label: e.employeeName,
                    sublabel: `${e.invoiceCount} inv`,
                    value: Number(e.netSalesAmount ?? 0),
                    formattedValue:
                      e.netSalesAmount ??
                      e.byCurrency.map((c) => `${c.rawTotal} ${c.currencyCode}`).join(' + '),
                  }))}
                />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle as="h2" className="text-sm font-semibold">
                {isRtl ? 'اتجاه فروقات النقدية' : 'Cash Variance Trends'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <DashboardTrendChart
                primaryLabel={isRtl ? 'إجمالي الفروقات المطلقة' : 'Abs Cash Variance'}
                secondaryLabel={isRtl ? 'صافي الفرق' : 'Net Variance'}
                unit={cashVarQ.data?.data?.currencyCode ?? ''}
                points={(cashVarQ.data?.data?.series ?? []).map((p) => ({
                  label: p.bucketDate,
                  value: Number(p.absCashVariance ?? 0),
                  secondaryValue: Number(p.netCashVariance ?? 0),
                }))}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Category 4: Stock Count & Transfers Analytics (3 Endpoints) */}
      {activeCategory.key === 'operations' && (canAcc || canInv) && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {canAcc && (
              <MetricCard
                label={isRtl ? 'دقة الجرد المخزني %' : 'Stock Accuracy %'}
                value={
                  accQ.data?.data?.accuracyPercent
                    ? `${accQ.data.data.accuracyPercent}%`
                    : isRtl
                      ? 'لا توجد بيانات'
                      : 'No Data'
                }
                icon={<Target className="h-4 w-4" />}
              />
            )}
            {canInv && (
              <>
                <MetricCard
                  label={isRtl ? 'متوسط دورة التحويل (س)' : 'Avg Transfer Cycle (hrs)'}
                  value={transferLeadQ.data?.data?.summary.avgTotalCycleHours ?? '—'}
                  icon={<GitCompareArrows className="h-4 w-4" />}
                />
                <MetricCard
                  label={isRtl ? 'تجاوزات SLA التحويل' : 'Transfer SLA Breaches'}
                  value={
                    transferLeadQ.data?.data
                      ? `${transferLeadQ.data.data.summary.slaBreachCount} (${transferLeadQ.data.data.summary.slaBreachRatePercent ?? 0}%)`
                      : '—'
                  }
                  icon={<GitCompareArrows className="h-4 w-4" />}
                />
              </>
            )}
            {canAcc && canFin && (
              <MetricCard
                label={isRtl ? 'إجمالي قيمة الفروقات' : 'Abs Count Variance Value'}
                value={accQ.data?.data?.absVarianceValue ?? '—'}
                unit={accQ.data?.data?.currencyCode ?? ''}
                icon={<Target className="h-4 w-4" />}
              />
            )}
          </div>

          {canAcc && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle as="h2" className="text-sm font-semibold">
                  {isRtl ? 'اتجاه دقة الجرد المخزني' : 'Stock Count Accuracy Trends'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DashboardTrendChart
                  primaryLabel={isRtl ? 'نسبة الدقة %' : 'Accuracy %'}
                  unit="%"
                  points={(scTrendsQ.data?.data?.series ?? []).map((p) => ({
                    label: p.bucketDate,
                    value: Number(p.accuracyPercent ?? 0),
                  }))}
                />
              </CardContent>
            </Card>
          )}

          {canInv && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle as="h2" className="text-sm font-semibold">
                  {isRtl ? 'زمن تنفيذ التحويلات المخزنية' : 'Transfer Lead Time & SLA Details'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DashboardDataTable
                  columns={transferCols}
                  data={transferLeadQ.data?.data?.items ?? []}
                  isLoading={transferLeadQ.isLoading}
                  isFetching={transferLeadQ.isFetching}
                  error={transferLeadQ.error}
                  onRetry={() => void transferLeadQ.refetch()}
                />
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  )
}
