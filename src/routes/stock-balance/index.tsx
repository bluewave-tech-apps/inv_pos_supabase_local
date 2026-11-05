/**
 * Centralized Stock Balances Dashboard View
 * Feature: 007-stock-balance-engine
 */

import React, { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  Filter,
  Download,
  RefreshCw,
  Search,
  PackagePlus,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  getStockBalancesServerFn,
  exportStockBalancesCsvServerFn,
} from '@/modules/stock-balance/api/stock-balances.server'
import { listWarehousesForStockServerFn } from '@/modules/stock-balance/api/stock-transactions.server'
import { useStockBalancesStore } from '@/modules/stock-balance/stores/stock-balances-store'
import { StockBalanceLayout } from '@/modules/stock-balance/components/layout/StockBalanceLayout'
import { StockKPICards } from '@/modules/stock-balance/components/stock-balances/StockKPICards'
import { StockBalanceFilterDrawer } from '@/modules/stock-balance/components/stock-balances/StockBalanceFilterDrawer'
import { StockBalanceTable } from '@/modules/stock-balance/components/stock-balances/StockBalanceTable'
import { StockDetailModal } from '@/modules/stock-balance/components/stock-balances/StockDetailModal'
import { OpeningStockModal } from '@/modules/stock-balance/components/stock-transactions/OpeningStockModal'
import type { StockBalanceDTO } from '@/modules/stock-balance/types/stock-balance.types'

export const Route = createFileRoute('/stock-balance/')({
  component: StockBalancesDashboardPage,
})

function StockBalancesDashboardPage() {
  const { t } = useTranslation()
  const {
    search,
    setSearch,
    warehouseId,
    stockStatus,
    outOfStockOnly,
    lowStockOnly,
    page,
    setPage,
    pageSize,
    isFilterDrawerOpen,
    setFilterDrawerOpen,
  } = useStockBalancesStore()

  const [selectedBalanceForDetail, setSelectedBalanceForDetail] = useState<StockBalanceDTO | null>(null)
  const [isOpeningStockOpen, setIsOpeningStockOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  // 1. Fetch Warehouses for dropdowns
  const { data: warehouses = [] } = useQuery<Array<{ id: string; name: string; warehouseCode: string }>>({
    queryKey: ['stock-warehouses-dropdown'],
    queryFn: () => listWarehousesForStockServerFn(),
  })

  // 2. Fetch Stock Balances
  const {
    data: balanceRes,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: [
      'stock-balances',
      search,
      warehouseId,
      stockStatus,
      outOfStockOnly,
      lowStockOnly,
      page,
      pageSize,
    ],
    queryFn: () =>
      getStockBalancesServerFn({
        data: {
          search: search || undefined,
          warehouseId: warehouseId === 'ALL' ? undefined : warehouseId,
          stockStatus: stockStatus === 'ALL' ? undefined : (stockStatus as any),
          outOfStockOnly,
          lowStockOnly,
          page,
          pageSize,
        },
      }),
  })

  const balances = balanceRes?.data ?? []
  const pagination = balanceRes?.pagination
  const kpi = balanceRes?.kpi

  // Handle CSV Download
  const handleExportCsv = async () => {
    setIsExporting(true)
    try {
      const csvData = await exportStockBalancesCsvServerFn({
        data: {
          search: search || undefined,
          warehouseId: warehouseId === 'ALL' ? undefined : warehouseId,
          stockStatus: stockStatus === 'ALL' ? undefined : (stockStatus as any),
          outOfStockOnly,
          lowStockOnly,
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
    } catch (err: any) {
      console.error('Failed to export CSV:', err)
    } finally {
      setIsExporting(false)
    }
  }

  const actions = (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setFilterDrawerOpen(!isFilterDrawerOpen)}
        className={isFilterDrawerOpen ? 'bg-muted' : ''}
      >
        <Filter className="w-4 h-4 mr-1.5" />
        {t('stockBalance.filters', 'Filters')}
      </Button>

      <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={isExporting}>
        <Download className={`w-4 h-4 mr-1.5 ${isExporting ? 'animate-bounce' : ''}`} />
        {t('stockBalance.exportCsv', 'Export CSV')}
      </Button>

      <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
        <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
        {t('common.refresh', 'Refresh')}
      </Button>

      <Button
        size="sm"
        onClick={() => setIsOpeningStockOpen(true)}
        className="bg-amber-400 text-slate-950 hover:bg-amber-300 font-semibold text-xs"
      >
        <PackagePlus className="w-4 h-4 mr-1.5" />
        {t('stockBalance.openingStock', 'Opening Stock')}
      </Button>
    </>
  )

  return (
    <StockBalanceLayout actions={actions}>
      <div className="space-y-6">
        {/* KPI Cards Row */}
        <StockKPICards kpi={kpi} isLoading={isLoading} />

        {/* Filter Drawer Component */}
        <StockBalanceFilterDrawer
          warehouses={warehouses}
          isOpen={isFilterDrawerOpen}
          onClose={() => setFilterDrawerOpen(false)}
        />

        {/* Search & Action Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('stockBalance.searchPlaceholder', 'Search by SKU, item name, inventory code...')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
        </div>

        {/* Main Stock Balances Data Table */}
        <StockBalanceTable
          balances={balances}
          isLoading={isLoading}
          onInspectDetail={(item: StockBalanceDTO) => setSelectedBalanceForDetail(item)}
        />

        {/* Pagination Navigation */}
        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border pt-4">
            <div className="text-sm text-muted-foreground">
              Showing page <span className="font-semibold text-foreground">{pagination.page}</span> of{' '}
              <span className="font-semibold text-foreground">{pagination.totalPages}</span> (
              {pagination.totalRecords} total items)
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(page - 1)}
                disabled={page <= 1 || isLoading}
              >
                <ChevronLeft className="w-4 h-4 mr-1" />
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage(page + 1)}
                disabled={page >= pagination.totalPages || isLoading}
              >
                Next
                <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* Stock Detail Modal (Dimensions breakdown) */}
        {selectedBalanceForDetail && (
          <StockDetailModal
            balance={selectedBalanceForDetail}
            isOpen={!!selectedBalanceForDetail}
            onClose={() => setSelectedBalanceForDetail(null)}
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
