import type { ColumnDef } from '@tanstack/react-table'
import { CheckCircle2, Flame, Layers, Package, ShieldCheck } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { MetricCard } from '@/components/design-system/MetricCard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { extractDashboardRows, useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type {
  CatalogHealthSummaryDTO,
  DashboardAuthorizationMetadata,
  ProductMissingDataRowDTO,
  ProductMovementRowDTO,
  ProductPendingApprovalRowDTO,
  ProductsStatusesResponseDTO,
  ProductsSummaryDTO,
} from '../../types/dashboard.types'
import { DashboardHorizontalBarChart } from '../charts/DashboardSvgCharts'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

const ProductDetailDrawer = lazy(() =>
  import('../drawers/ProductDetailDrawer').then((m) => ({
    default: m.ProductDetailDrawer,
  })),
)

type ProductsSubView =
  | 'statuses'
  | 'pending-approval'
  | 'catalog-health'
  | 'missing-data'
  | 'top-moving'
  | 'slow-moving'
  | 'non-moving'

export function ProductsTab({ authMeta }: { authMeta: DashboardAuthorizationMetadata }) {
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
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null)

  const canView = authMeta.permissions['dashboard.products.view']
  const canStatus = authMeta.permissions['dashboard.products.status.view']
  const canApproval = authMeta.permissions['dashboard.products.approval.view']
  const canHealth = authMeta.permissions['dashboard.products.catalog_health.view']
  const canMovement = authMeta.permissions['dashboard.products.movement.view']
  const canViewSales = authMeta.permissions['dashboard.pos.sales.view']

  const subViewConfigs: Array<{
    key: ProductsSubView
    path: string
    perm: boolean
    en: string
    ar: string
  }> = useMemo(
    () => [
      {
        key: 'statuses',
        path: '/api/dashboard/products/statuses',
        perm: canStatus,
        en: 'Status Breakdown',
        ar: 'توزيع الحالات',
      },
      {
        key: 'top-moving',
        path: '/api/dashboard/products/top-moving',
        perm: canMovement,
        en: 'Top Moving',
        ar: 'الأعلى حركة',
      },
      {
        key: 'slow-moving',
        path: '/api/dashboard/products/slow-moving',
        perm: canMovement,
        en: 'Slow Moving',
        ar: 'بطيئة الحركة',
      },
      {
        key: 'non-moving',
        path: '/api/dashboard/products/non-moving',
        perm: canMovement,
        en: 'Non-Moving',
        ar: 'راكدة',
      },
      {
        key: 'pending-approval',
        path: '/api/dashboard/products/pending-approval',
        perm: canApproval,
        en: 'Pending Approval',
        ar: 'بانتظار الاعتماد',
      },
      {
        key: 'catalog-health',
        path: '/api/dashboard/products/catalog-health',
        perm: canHealth,
        en: 'Catalog Health',
        ar: 'جودة الكتالوج',
      },
      {
        key: 'missing-data',
        path: '/api/dashboard/products/missing-data',
        perm: canHealth,
        en: 'Missing Mandatory Data',
        ar: 'نقص البيانات الإلزامية',
      },
    ],
    [canStatus, canMovement, canApproval, canHealth],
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

  const summaryQ = useDashboardQuery<ProductsSummaryDTO>(
    ['dashboard', 'products', 'summary'],
    '/api/dashboard/products/summary',
    undefined,
    canView,
  )

  const listQ = useDashboardQuery<
    | ProductsStatusesResponseDTO
    | CatalogHealthSummaryDTO
    | ProductPendingApprovalRowDTO[]
    | ProductMissingDataRowDTO[]
    | ProductMovementRowDTO[]
  >(
    ['dashboard', 'products', resolvedSubView.key],
    resolvedSubView.path,
    filters,
    canView && resolvedSubView.perm,
  )

  const columns = useMemo<ColumnDef<Record<string, unknown>, unknown>[]>(() => {
    if (resolvedSubView.key === 'statuses') {
      return [
        { accessorKey: 'product_code', header: isRtl ? 'الكود' : 'Code' },
        { accessorKey: 'name', header: isRtl ? 'الاسم' : 'Product Name' },
        { accessorKey: 'primary_sku', header: 'SKU' },
        { accessorKey: 'category_name', header: isRtl ? 'التصنيف' : 'Category' },
        {
          accessorKey: 'status',
          header: isRtl ? 'الحالة' : 'Status',
          cell: ({ row }) => (
            <AirtableBadge
              variant={
                row.original.status === 'ACTIVE'
                  ? 'emerald'
                  : row.original.status === 'PENDING_APPROVAL'
                    ? 'amber'
                    : 'slate'
              }
            >
              {String(row.original.status ?? '')}
            </AirtableBadge>
          ),
        },
        { accessorKey: 'variant_count', header: isRtl ? 'المتغيرات' : 'Variants' },
      ]
    }
    if (resolvedSubView.key === 'pending-approval') {
      return [
        { accessorKey: 'product_code', header: isRtl ? 'الكود' : 'Code' },
        { accessorKey: 'name', header: isRtl ? 'الاسم' : 'Product Name' },
        { accessorKey: 'primary_sku', header: 'SKU' },
        { accessorKey: 'category_name', header: isRtl ? 'التصنيف' : 'Category' },
        {
          accessorKey: 'submitted_by',
          header: isRtl ? 'مقدم الطلب' : 'Submitted By',
          cell: ({ row }) => String(row.original.submitted_by ?? '—'),
        },
        {
          accessorKey: 'submitted_at',
          header: isRtl ? 'تاريخ التقديم' : 'Submitted At',
          cell: ({ row }) =>
            row.original.submitted_at
              ? new Date(String(row.original.submitted_at)).toLocaleDateString()
              : '—',
        },
      ]
    }
    if (resolvedSubView.key === 'missing-data') {
      return [
        { accessorKey: 'product_code', header: isRtl ? 'الكود' : 'Code' },
        { accessorKey: 'name', header: isRtl ? 'الاسم' : 'Product Name' },
        { accessorKey: 'primary_sku', header: 'SKU' },
        {
          accessorKey: 'status',
          header: isRtl ? 'الحالة' : 'Status',
          cell: ({ row }) => (
            <AirtableBadge variant="amber">{String(row.original.status ?? '')}</AirtableBadge>
          ),
        },
        {
          accessorKey: 'missing_fields',
          header: isRtl ? 'الحقول الإلزامية الناقصة' : 'Missing Mandatory Fields',
          cell: ({ row }) => {
            const fields = Array.isArray(row.original.missing_fields)
              ? (row.original.missing_fields as string[])
              : []
            return fields.length > 0 ? fields.join(', ') : '—'
          },
        },
      ]
    }

    const cols: ColumnDef<Record<string, unknown>, unknown>[] = [
      { accessorKey: 'product_code', header: isRtl ? 'كود الصنف' : 'Code' },
      { accessorKey: 'name', header: isRtl ? 'اسم الصنف' : 'Product' },
      { accessorKey: 'primary_sku', header: 'SKU' },
      { accessorKey: 'on_hand_quantity', header: isRtl ? 'الرصيد الفعلي' : 'On Hand' },
      { accessorKey: 'outbound_quantity', header: isRtl ? 'الكمية الصادرة' : 'Outbound Qty' },
    ]
    if (canViewSales) {
      cols.push({
        accessorKey: 'sales_revenue',
        header: isRtl ? 'إيراد المبيعات' : 'Sales Revenue',
        cell: ({ row }) =>
          row.original.sales_revenue !== null && row.original.sales_revenue !== undefined
            ? String(row.original.sales_revenue)
            : '—',
      })
    }
    return cols
  }, [resolvedSubView.key, canViewSales, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.products.view" />
  }

  const s = summaryQ.data?.data
  const rawListData = listQ.data?.data
  const statusPayload =
    resolvedSubView.key === 'statuses' &&
    rawListData &&
    !Array.isArray(rawListData) &&
    'distribution' in rawListData
      ? (rawListData as ProductsStatusesResponseDTO)
      : null
  const healthPayload =
    resolvedSubView.key === 'catalog-health' &&
    rawListData &&
    !Array.isArray(rawListData) &&
    'completeness_percent' in rawListData
      ? (rawListData as CatalogHealthSummaryDTO)
      : null

  const rows: Record<string, unknown>[] = statusPayload
    ? (statusPayload.items as unknown as Record<string, unknown>[])
    : extractDashboardRows<Record<string, unknown>>(rawListData)

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label={isRtl ? 'إجمالي المنتجات' : 'Total Products'}
          value={s ? s.total.toLocaleString() : '—'}
          icon={<Package className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'المنتجات النشطة' : 'Active Catalog'}
          value={s ? s.active.toLocaleString() : '—'}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'بانتظار الاعتماد' : 'Pending Approval'}
          value={s ? s.pending_approval.toLocaleString() : '—'}
          icon={<Flame className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'بمتغيرات / مسودة' : 'With Variants / Draft'}
          value={s ? `${s.with_variants} / ${s.draft}` : '—'}
          icon={<Layers className="h-4 w-4" />}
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

      {!resolvedSubView.perm ? (
        <DashboardDeniedCard permission="dashboard.products.status.view" />
      ) : resolvedSubView.key === 'catalog-health' ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle as="h2" className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="h-4 w-4 text-[var(--status-emerald-text)]" aria-hidden="true" />
              {isRtl
                ? 'صحة واكتمال بيانات الكتالوج الإلزامية'
                : 'Mandatory Catalog Completeness Health'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <MetricCard
                label={isRtl ? 'نسبة الاكتمال' : 'Completeness Score'}
                value={healthPayload ? `${healthPayload.completeness_percent}%` : '—'}
              />
              <MetricCard
                label={isRtl ? 'المنتجات المقيمة' : 'Evaluated Products'}
                value={healthPayload?.total_products ?? 0}
              />
              <MetricCard
                label={isRtl ? 'مكتملة' : 'Healthy Products'}
                value={healthPayload?.healthy_products ?? 0}
              />
              <MetricCard
                label={isRtl ? 'ناقصة البيانات' : 'Incomplete Products'}
                value={healthPayload?.incomplete_products ?? 0}
              />
            </div>
            {healthPayload && (
              <div className="space-y-1.5">
                <div className="font-medium text-foreground">
                  {isRtl
                    ? 'الحقول الإلزامية المعتمدة (بدون احتساب الحقول الاختيارية):'
                    : 'Mandatory Completeness Rules (Optional attributes never penalized):'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {healthPayload.mandatory_rules.map((rule) => (
                    <AirtableBadge key={rule} variant="blue">
                      {rule}
                    </AirtableBadge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {statusPayload && statusPayload.distribution.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle as="h2" className="text-xs font-semibold text-muted-foreground">
                  {isRtl ? 'توزيع حالات المنتجات' : 'Product Lifecycle Distribution'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <DashboardHorizontalBarChart
                  items={statusPayload.distribution.map((d) => ({
                    id: d.status,
                    label: d.status,
                    value: d.count,
                    formattedValue: d.count.toLocaleString(),
                  }))}
                />
              </CardContent>
            </Card>
          )}

          <DashboardDataTable
            columns={columns}
            data={rows}
            isLoading={listQ.isLoading}
            isFetching={listQ.isFetching}
            error={listQ.error}
            onRetry={() => void listQ.refetch()}
            onRowClick={(row) => {
              const id = (row.id ?? row.product_id) as string | undefined
              if (id) setSelectedProductId(String(id))
            }}
            pagination={listQ.data?.pagination}
            onPageChange={setPage}
          />
        </div>
      )}

      {selectedProductId && (
        <Suspense fallback={null}>
          <ProductDetailDrawer
            productId={selectedProductId}
            onClose={() => setSelectedProductId(null)}
            authMeta={authMeta}
          />
        </Suspense>
      )}
    </div>
  )
}
