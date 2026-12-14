/**
 * Centralized Stock Balances Dashboard View
 * Feature: 007-stock-balance-engine
 */

import React, { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import {
  Download,
  RefreshCw,
  PackagePlus,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import i18n from '@/lib/i18n'
import { formatLocaleNumber } from '@/lib/i18n/format'
import { generateSeoMeta } from '@/lib/seo/meta'
import { requirePermission } from '@/modules/rbac/utils/route-guards'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select'
import {
  getStockBalancesServerFn,
  exportStockBalancesCsvServerFn,
  getStockBalanceDimensionsServerFn,
  listBranchesForStockServerFn,
} from '@/modules/stock-balance/api/stock-balances.server'
import { listWarehousesForStockServerFn } from '@/modules/stock-balance/api/stock-transactions.server'
import { listCategoriesForStockServerFn } from '@/modules/stock-balance/api/stock-lookups.server'
import { useStockBalancesStore } from '@/modules/stock-balance/stores/stock-balances-store'
import { StockBalanceLayout } from '@/modules/stock-balance/components/layout/StockBalanceLayout'
import { StockKPICards } from '@/modules/stock-balance/components/stock-balances/StockKPICards'
import { StockBalanceFilterDrawer } from '@/modules/stock-balance/components/stock-balances/StockBalanceFilterDrawer'
import { StockBalanceTable } from '@/modules/stock-balance/components/stock-balances/StockBalanceTable'
import { StockDetailModal } from '@/modules/stock-balance/components/stock-balances/StockDetailModal'
import { OpeningStockModal } from '@/modules/stock-balance/components/stock-transactions/OpeningStockModal'
import type {
  StockBalanceDTO,
  StockLevelFilter,
} from '@/modules/stock-balance/types/stock-balance.types'

export const Route = createFileRoute('/stock-balance/')({
  beforeLoad: async () => {
    await requirePermission('inventory.stock.view', '/stock-balance')
  },
  head: () => ({
    meta: generateSeoMeta({
      title: i18n.t('stockBalance:seo.indexTitle', 'Stock Balances | Inventory ERP'),
      description: i18n.t(
        'stockBalance:seo.indexDescription',
        'Real-time multi-warehouse physical balances, allocated stock, and available-to-promise (ATP) inventory.'
      ),
    }),
  }),
  component: StockBalancesDashboardPage,
})

const PAGE_SIZE_OPTIONS = [25, 50, 100] as const

function StockBalancesDashboardPage() {
  const { t, i18n: i18nInstance } = useTranslation()
  const {
    search,
    setSearch,
    branchId,
    warehouseId,
    locationId,
    categoryId,
    stockStatus,
    setStockStatus,
    stockLevel,
    setStockLevel,
    lowStockOnly,
    outOfStockOnly,
    includeInactiveWarehouses,
    sortBy,
    sortOrder,
    setSort,
    page,
    setPage,
    pageSize,
    setPageSize,
    resetFilters,
  } = useStockBalancesStore()

  const [localSearch, setLocalSearch] = useState(search)
  const [selectedBalanceForDetail, setSelectedBalanceForDetail] = useState<StockBalanceDTO | null>(
    null
  )
  const [isOpeningStockOpen, setIsOpeningStockOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  // Debounce local search input into store search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (localSearch !== search) {
        setSearch(localSearch)
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [localSearch, search, setSearch])

  const handleSearchInputChange = (val: string) => {
    setLocalSearch(val)
    if (val === '' && search !== '') {
      setSearch('')
    }
  }

  const handleResetAllFilters = () => {
    setLocalSearch('')
    resetFilters()
  }

  // 1. Fetch Authorized Warehouses (strictly ACTIVE by default, optional inactive toggle, branch-filtered)
  const { data: warehouses = [] } = useQuery({
    queryKey: ['stock-warehouses-dropdown', includeInactiveWarehouses, branchId],
    queryFn: () =>
      listWarehousesForStockServerFn({
        data: {
          includeInactive: includeInactiveWarehouses,
          branchId: branchId === 'ALL' ? undefined : branchId,
        },
      }),
  })

  // 2. Fetch Authorized Active Branches
  const { data: branches = [] } = useQuery({
    queryKey: ['stock-branches-dropdown'],
    queryFn: () => listBranchesForStockServerFn(),
  })

  // 3. Fetch Active Product Categories
  const { data: categories = [] } = useQuery({
    queryKey: ['stock-categories-dropdown'],
    queryFn: () => listCategoriesForStockServerFn(),
  })

  // 4. Fetch Stock Balances
  const {
    data: balanceRes,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: [
      'stock-balances',
      search,
      branchId,
      warehouseId,
      locationId,
      categoryId,
      stockStatus,
      stockLevel,
      lowStockOnly,
      outOfStockOnly,
      includeInactiveWarehouses,
      sortBy,
      sortOrder,
      page,
      pageSize,
    ],
    queryFn: () =>
      getStockBalancesServerFn({
        data: {
          search: search || undefined,
          branchId: branchId === 'ALL' ? undefined : branchId,
          warehouseId: warehouseId === 'ALL' ? undefined : warehouseId,
          locationId: locationId === 'ALL' ? undefined : locationId,
          categoryId: categoryId === 'ALL' ? undefined : categoryId,
          stockStatus: stockStatus === 'ALL' ? undefined : (stockStatus as any),
          stockLevel,
          lowStockOnly,
          outOfStockOnly,
          includeInactiveWarehouses,
          sortBy,
          sortOrder,
          page,
          pageSize,
        },
      }),
  })

  // 5. Lazy-fetch detailed dimensions (bins, batches, serials, reorder policy) when inspecting a row
  const { data: dimensionsData, isLoading: isLoadingDimensions } = useQuery({
    queryKey: [
      'stock-balance-dimensions',
      selectedBalanceForDetail?.inventoryItemId,
      selectedBalanceForDetail?.warehouseId,
    ],
    queryFn: () =>
      getStockBalanceDimensionsServerFn({
        data: {
          inventoryItemId: selectedBalanceForDetail!.inventoryItemId,
          warehouseId: selectedBalanceForDetail!.warehouseId,
        },
      }),
    enabled: !!selectedBalanceForDetail,
  })

  const balances = balanceRes?.data ?? []
  const pagination = balanceRes?.pagination
  const kpi = balanceRes?.kpi

  const hasActiveFilters =
    Boolean(search.trim()) ||
    branchId !== 'ALL' ||
    warehouseId !== 'ALL' ||
    locationId !== 'ALL' ||
    categoryId !== 'ALL' ||
    stockStatus !== 'ALL' ||
    stockLevel !== 'ALL' ||
    includeInactiveWarehouses

  // Handle CSV Download
  const handleExportCsv = async () => {
    setIsExporting(true)
    try {
      const csvData = await exportStockBalancesCsvServerFn({
        data: {
          search: search || undefined,
          branchId: branchId === 'ALL' ? undefined : branchId,
          warehouseId: warehouseId === 'ALL' ? undefined : warehouseId,
          locationId: locationId === 'ALL' ? undefined : locationId,
          categoryId: categoryId === 'ALL' ? undefined : categoryId,
          stockStatus: stockStatus === 'ALL' ? undefined : (stockStatus as any),
          stockLevel,
          lowStockOnly,
          outOfStockOnly,
          includeInactiveWarehouses,
          sortBy,
          sortOrder,
        },
      })

      const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.setAttribute('href', url)
      link.setAttribute('download', `stock_balances_${new Date().toISOString().slice(0, 10)}.csv`)
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (err: any) {
      console.error('Failed to export CSV:', err)
      toast.error(err?.message || t('stockBalance.errors.exportCsvFailed', 'Failed to export stock balances CSV.'))
    } finally {
      setIsExporting(false)
    }
  }

  const actions = (
    <div className="flex items-center gap-2 flex-nowrap">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleExportCsv}
        disabled={isExporting}
        className="shrink-0"
      >
        <Download className={`w-4 h-4 me-1.5 ${isExporting ? 'animate-bounce' : ''}`} />
        {t('stockBalance.exportCsv', 'Export CSV')}
      </Button>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => refetch()}
        disabled={isLoading}
        className="shrink-0"
      >
        <RefreshCw className={`w-4 h-4 me-1.5 ${isLoading ? 'animate-spin' : ''}`} />
        {t('common.refresh', 'Refresh')}
      </Button>

      <Button
        type="button"
        size="sm"
        onClick={() => setIsOpeningStockOpen(true)}
        className="bg-primary text-primary-foreground hover:bg-primary-hover font-semibold text-xs shrink-0"
      >
        <PackagePlus className="w-4 h-4 me-1.5" />
        {t('stockBalance.openingStock', 'Opening Stock')}
      </Button>
    </div>
  )

  const totalRecords = pagination?.totalRecords ?? 0
  const totalPages = Math.max(pagination?.totalPages ?? 1, 1)
  const showingFrom = totalRecords === 0 ? 0 : (page - 1) * pageSize + 1
  const showingTo = Math.min(page * pageSize, totalRecords)

  return (
    <StockBalanceLayout actions={actions}>
      <div className="space-y-4">
        {/* Interactive KPI Cards Row */}
        <StockKPICards
          kpi={kpi}
          isLoading={isLoading}
          activeStatus={stockStatus}
          activeStockLevel={stockLevel}
          onSelectStatus={(status) => setStockStatus(status)}
          onSelectStockLevel={(lvl: StockLevelFilter) => setStockLevel(lvl)}
        />

        {/* Inline Filter Toolbar, Collapsible Advanced Filters & Active Filter Chips */}
        <StockBalanceFilterDrawer
          warehouses={warehouses}
          branches={branches}
          categories={categories}
          searchValue={localSearch}
          onSearchChange={handleSearchInputChange}
        />

        {/* Main Stock Balances Data Table */}
        <StockBalanceTable
          balances={balances}
          isLoading={isLoading}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={setSort}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={handleResetAllFilters}
          onInspectDetail={(item: StockBalanceDTO) => setSelectedBalanceForDetail(item)}
        />

        {/* Pagination & Page-Size Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-border pt-3">
          <div className="text-xs text-muted-foreground">
            {t('stockBalance.pagination.showingRange', 'Showing {{from}}–{{to}} of {{total}} records', {
              from: formatLocaleNumber(showingFrom, i18nInstance.language),
              to: formatLocaleNumber(showingTo, i18nInstance.language),
              total: formatLocaleNumber(totalRecords, i18nInstance.language),
            })}
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground">
                {t('stockBalance.pagination.rowsPerPage', 'Rows')}
              </span>
              <div className="w-[72px]">
                <Select
                  value={String(pageSize)}
                  onValueChange={(val) => setPageSize(Number(val))}
                >
                  <SelectTrigger className="h-7 text-xs">
                    <span>{formatLocaleNumber(pageSize, i18nInstance.language)}</span>
                  </SelectTrigger>
                  <SelectContent>
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <SelectItem key={size} value={String(size)}>
                        {formatLocaleNumber(size, i18nInstance.language)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setPage(page - 1)}
                disabled={page <= 1 || isLoading}
              >
                <ChevronLeft className="w-3.5 h-3.5 me-1 rtl:rotate-180" />
                {t('stockBalance.pagination.previous', 'Previous')}
              </Button>
              <span className="text-xs text-muted-foreground px-1">
                {t('stockBalance.pagination.pageOf', 'Page {{page}} of {{totalPages}}', {
                  page: formatLocaleNumber(page, i18nInstance.language),
                  totalPages: formatLocaleNumber(totalPages, i18nInstance.language),
                })}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setPage(page + 1)}
                disabled={page >= totalPages || isLoading}
              >
                {t('stockBalance.pagination.next', 'Next')}
                <ChevronRight className="w-3.5 h-3.5 ms-1 rtl:rotate-180" />
              </Button>
            </div>
          </div>
        </div>

        {/* Hydrated Stock Detail Modal (Dimensions breakdown) */}
        {selectedBalanceForDetail && (
          <StockDetailModal
            balance={selectedBalanceForDetail}
            isOpen={!!selectedBalanceForDetail}
            onClose={() => setSelectedBalanceForDetail(null)}
            locations={dimensionsData?.locations ?? []}
            batches={dimensionsData?.batches ?? []}
            serials={dimensionsData?.serials ?? []}
            reorderPolicy={dimensionsData?.reorderPolicy ?? null}
            isLoadingDimensions={isLoadingDimensions}
          />
        )}

        {/* Opening Stock Multi-line Onboarding Modal */}
        <OpeningStockModal
          warehouses={warehouses}
          isOpen={isOpeningStockOpen}
          onClose={() => setIsOpeningStockOpen(false)}
          onSuccess={() => {
            setIsOpeningStockOpen(false)
            refetch()
          }}
        />
      </div>
    </StockBalanceLayout>
  )
}
