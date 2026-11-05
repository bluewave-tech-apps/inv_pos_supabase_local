/**
 * Centralized Stock Balances Dashboard View
 * Feature: 007-stock-balance-engine (US11 / T076, US9 / T064)
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Boxes,
  Layers,
  Filter,
  Download,
  RefreshCw,
  Search,
  PackagePlus,
  Store,
  Bookmark,
  History,
  Scale,
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  getStockBalancesServerFn,
  exportStockBalancesCsvServerFn,
} from '@/modules/inventory/api/stock-balances.server';
import { listWarehousesForStockServerFn } from '@/modules/inventory/api/stock-transactions.server';
import { useStockBalancesStore } from '@/modules/inventory/stores/stock-balances-store';
import { StockKPICards } from '@/modules/inventory/components/stock-balances/StockKPICards';
import { StockBalanceFilterDrawer } from '@/modules/inventory/components/stock-balances/StockBalanceFilterDrawer';
import { StockBalanceTable } from '@/modules/inventory/components/stock-balances/StockBalanceTable';
import { StockDetailModal } from '@/modules/inventory/components/stock-balances/StockDetailModal';
import { OpeningStockModal } from '@/modules/inventory/components/stock-transactions/OpeningStockModal';
import type { StockBalanceDTO } from '@/modules/inventory/types/stock-balance.types';

export const Route = createFileRoute('/inventory/stock/')({
  component: StockBalancesDashboardPage,
});

export function StockBalancesDashboardPage() {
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
  } = useStockBalancesStore();

  const [selectedBalanceForDetail, setSelectedBalanceForDetail] = useState<StockBalanceDTO | null>(
    null
  );
  const [isOpeningStockOpen, setIsOpeningStockOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // 1. Fetch Warehouses for dropdowns
  const { data: warehouses = [] } = useQuery<Array<{ id: string; name: string; warehouseCode: string }>>({
    queryKey: ['stock-warehouses-dropdown'],
    queryFn: () => listWarehousesForStockServerFn(),
  });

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
  });

  const balances = balanceRes?.data ?? [];
  const pagination = balanceRes?.pagination;
  const kpi = balanceRes?.kpi;

  // Handle CSV Download
  const handleExportCsv = async () => {
    setIsExporting(true);
    try {
      const csvData = await exportStockBalancesCsvServerFn({
        data: {
          search: search || undefined,
          warehouseId: warehouseId === 'ALL' ? undefined : warehouseId,
          stockStatus: stockStatus === 'ALL' ? undefined : (stockStatus as any),
          outOfStockOnly,
          lowStockOnly,
        },
      });

      const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `stock_balances_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err: any) {
      console.error('Failed to export CSV:', err);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Top Header & Navigation Links */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1 text-sm text-muted-foreground">
            <Link to="/inventory" className="hover:text-foreground">
              Inventory
            </Link>
            <span>/</span>
            <span>Stock Balances</span>
          </div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">Centralized Inventory Stock</h1>
            <Badge variant="outline" className="border-emerald-500 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40">
              <ShieldCheck className="w-3 h-3 mr-1" />
              ACID Balance Engine
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Authoritative real-time physical balances, multi-warehouse routing, and audit trail.
          </p>
        </div>

        {/* Quick Route Switches */}
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/inventory/stock/store-availability">
            <Button variant="outline" size="sm">
              <Store className="w-4 h-4 mr-1.5" />
              Store Availability
            </Button>
          </Link>

          <Link to="/inventory/stock/reservations">
            <Button variant="outline" size="sm">
              <Bookmark className="w-4 h-4 mr-1.5" />
              Reservations
            </Button>
          </Link>

          <Link to="/inventory/stock/transactions">
            <Button variant="outline" size="sm">
              <ArrowRightLeft className="w-4 h-4 mr-1.5" />
              Transactions
            </Button>
          </Link>

          <Link to="/inventory/stock/ledger">
            <Button variant="outline" size="sm">
              <History className="w-4 h-4 mr-1.5" />
              Perpetual Ledger
            </Button>
          </Link>

          <Link to="/inventory/stock/reconciliation">
            <Button variant="outline" size="sm">
              <Scale className="w-4 h-4 mr-1.5" />
              Reconciliation
            </Button>
          </Link>

          <Button size="sm" onClick={() => setIsOpeningStockOpen(true)}>
            <PackagePlus className="w-4 h-4 mr-1.5" />
            Opening Stock
          </Button>
        </div>
      </div>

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
            placeholder="Search by SKU, item name, inventory code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setFilterDrawerOpen(!isFilterDrawerOpen)}
            className={isFilterDrawerOpen ? 'bg-muted' : ''}
          >
            <Filter className="w-4 h-4 mr-1.5" />
            Filters
          </Button>

          <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={isExporting}>
            <Download className={`w-4 h-4 mr-1.5 ${isExporting ? 'animate-bounce' : ''}`} />
            Export CSV
          </Button>

          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Main Stock Balances Data Table */}
      <StockBalanceTable
        balances={balances}
        isLoading={isLoading}
        onInspectDetail={(b) => setSelectedBalanceForDetail(b)}
      />

      {/* Pagination Footer */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
          <div>
            Showing {(page - 1) * pageSize + 1} to{' '}
            {Math.min(page * pageSize, pagination.totalRecords)} of{' '}
            {pagination.totalRecords.toLocaleString()} stock balance records
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="h-8"
            >
              <ChevronLeft className="w-3.5 h-3.5 mr-1" />
              Previous
            </Button>
            <span className="font-medium">
              Page {page} of {pagination.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage(page + 1)}
              className="h-8"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </div>
        </div>
      )}

      {/* Stock Dimensions Detail Modal (T063 / T064) */}
      <StockDetailModal
        isOpen={!!selectedBalanceForDetail}
        onClose={() => setSelectedBalanceForDetail(null)}
        balance={selectedBalanceForDetail}
      />

      {/* Opening Stock Modal Wizard */}
      <OpeningStockModal
        isOpen={isOpeningStockOpen}
        onClose={() => setIsOpeningStockOpen(false)}
        onSuccess={() => refetch()}
        warehouses={warehouses}
      />
    </div>
  );
}

export default StockBalancesDashboardPage;

