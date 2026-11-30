import { useMemo, useState } from 'react'
import type { ColumnDef } from '@tanstack/react-table'
import { Package, CheckCircle2, Flame } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { MetricCard } from '@/components/design-system/MetricCard'
import AirtableBadge from '@/components/design-system/AirtableBadge'
import { useLanguage } from '@/lib/i18n/useLanguage'
import { useDashboardQuery } from '../../hooks/useDashboardApi'
import { useDashboardFilterStore } from '../../stores/dashboard-filter.store'
import type { DashboardAuthorizationMetadata } from '../../types/dashboard.types'
import { DashboardDataTable } from '../DashboardDataTable'
import { DashboardDeniedCard } from '../DashboardEmptyOrDenied'

type ProductsSubView = 'top-moving' | 'slow-moving' | 'pending-approval' | 'missing-data'

export function ProductsTab({
  authMeta,
}: {
  authMeta: DashboardAuthorizationMetadata
}) {
  const { isRtl } = useLanguage()
  const { branchId, warehouseId, search, page, pageSize, setPage } =
    useDashboardFilterStore()
  const [subView, setSubView] = useState<ProductsSubView>('top-moving')

  const canView = authMeta.permissions['dashboard.products.view']
  const canMovement = authMeta.permissions['dashboard.products.movement.view']
  const canApproval = authMeta.permissions['dashboard.products.approval.view']
  const canHealth = authMeta.permissions['dashboard.products.catalog_health.view']
  const canViewSales = authMeta.permissions['dashboard.pos.sales.view']

  const filters = {
    branch_id: branchId || undefined,
    warehouse_id: warehouseId || undefined,
    search: search || undefined,
    page,
    page_size: pageSize,
  }

  const summaryQ = useDashboardQuery<Record<string, any>>(
    ['dashboard', 'products', 'summary'],
    '/api/dashboard/products/summary',
    filters,
    canView,
  )

  const endpoint =
    subView === 'top-moving'
      ? '/api/dashboard/products/top-moving'
      : subView === 'slow-moving'
        ? '/api/dashboard/products/slow-moving'
        : subView === 'pending-approval'
          ? '/api/dashboard/products/pending-approval'
          : '/api/dashboard/products/missing-data'

  const listAllowed =
    subView === 'pending-approval'
      ? canApproval
      : subView === 'missing-data'
        ? canHealth
        : canMovement

  const listQ = useDashboardQuery<{ items?: Array<Record<string, any>> }>(
    ['dashboard', 'products', subView],
    endpoint,
    filters,
    canView && listAllowed,
  )

  const columns = useMemo<ColumnDef<Record<string, any>, unknown>[]>(() => {
    if (subView === 'pending-approval' || subView === 'missing-data') {
      return [
        { accessorKey: 'product_code', header: isRtl ? 'الكود' : 'Code' },
        { accessorKey: 'name', header: isRtl ? 'الاسم' : 'Product Name' },
        {
          accessorKey: 'status',
          header: isRtl ? 'الحالة' : 'Status',
          cell: ({ row }) => (
            <AirtableBadge variant="amber">
              {String(row.original.status ?? 'PENDING')}
            </AirtableBadge>
          ),
        },
        {
          accessorKey: 'issue_summary',
          header: isRtl ? 'ملاحظات' : 'Notes',
          cell: ({ row }) =>
            String(
              row.original.missing_fields?.join(', ') ??
                row.original.category_name ??
                '—',
            ),
        },
      ]
    }

    const base: ColumnDef<Record<string, any>, unknown>[] = [
      { accessorKey: 'product_code', header: isRtl ? 'كود الصنف' : 'Code' },
      { accessorKey: 'product_name', header: isRtl ? 'اسم الصنف' : 'Product' },
      { accessorKey: 'sold_quantity', header: isRtl ? 'الكمية المباعة' : 'Sold Qty' },
    ]
    if (canViewSales) {
      base.push({
        accessorKey: 'sales_revenue',
        header: isRtl ? 'إيراد المبيعات' : 'Sales Revenue',
        cell: ({ row }) => row.original.sales_revenue ?? '—',
      })
    }
    return base
  }, [subView, canViewSales, isRtl])

  if (!canView) {
    return <DashboardDeniedCard permission="dashboard.products.view" />
  }

  const s = summaryQ.data?.data ?? {}
  const rows = listQ.data?.data?.items ?? []

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          label={isRtl ? 'إجمالي المنتجات' : 'Total Products'}
          value={Number(s.total_products ?? 0)}
          icon={<Package className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'المنتجات النشطة' : 'Active Catalog'}
          value={Number(s.active_products ?? 0)}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricCard
          label={isRtl ? 'بانتظار الاعتماد' : 'Pending Approval'}
          value={Number(s.pending_approval_count ?? s.pending_approval ?? 0)}
          icon={<Flame className="h-4 w-4" />}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {canMovement && (
          <>
            <Button
              size="sm"
              variant={subView === 'top-moving' ? 'default' : 'outline'}
              onClick={() => setSubView('top-moving')}
            >
              {isRtl ? 'الأعلى حركة' : 'Top Moving'}
            </Button>
            <Button
              size="sm"
              variant={subView === 'slow-moving' ? 'default' : 'outline'}
              onClick={() => setSubView('slow-moving')}
            >
              {isRtl ? 'البطيئة' : 'Slow Moving'}
            </Button>
          </>
        )}
        {canApproval && (
          <Button
            size="sm"
            variant={subView === 'pending-approval' ? 'default' : 'outline'}
            onClick={() => setSubView('pending-approval')}
          >
            {isRtl ? 'بانتظار الاعتماد' : 'Pending Approval'}
          </Button>
        )}
        {canHealth && (
          <Button
            size="sm"
            variant={subView === 'missing-data' ? 'default' : 'outline'}
            onClick={() => setSubView('missing-data')}
          >
            {isRtl ? 'نقص بيانات الكتالوج' : 'Missing Data'}
          </Button>
        )}
      </div>

      {listAllowed ? (
        <DashboardDataTable
          columns={columns}
          data={rows}
          isLoading={listQ.isLoading}
          pagination={listQ.data?.pagination}
          onPageChange={setPage}
        />
      ) : (
        <DashboardDeniedCard permission="dashboard.products.movement.view" />
      )}
    </div>
  )
}
