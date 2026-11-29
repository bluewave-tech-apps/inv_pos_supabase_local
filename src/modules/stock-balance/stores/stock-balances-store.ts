/**
 * Zustand Store for Stock Balances Dashboard
 * Feature: 007-stock-balance-engine (US11 / T072)
 */

import { create } from 'zustand';
import type {
  StockBalanceDTO,
  StockBalanceFilter,
  StockLevelFilter,
} from '../types/stock-balance.types';

export type StockBalanceSortBy = NonNullable<StockBalanceFilter['sortBy']>;
export type StockBalanceSortOrder = NonNullable<StockBalanceFilter['sortOrder']>;

interface StockBalancesStoreState {
  search: string;
  branchId: string | 'ALL';
  warehouseId: string | 'ALL';
  locationId: string | 'ALL';
  categoryId: string | 'ALL';
  stockStatus: string | 'ALL';
  stockLevel: StockLevelFilter;
  lowStockOnly: boolean;
  outOfStockOnly: boolean;
  includeInactiveWarehouses: boolean;
  sortBy: StockBalanceSortBy;
  sortOrder: StockBalanceSortOrder;
  page: number;
  pageSize: number;
  viewMode: 'compact' | 'detailed';
  isFilterDrawerOpen: boolean;
  isAdvancedFiltersOpen: boolean;
  selectedBalance: StockBalanceDTO | null;

  setSearch: (search: string) => void;
  setBranchId: (branchId: string | 'ALL') => void;
  setWarehouseId: (warehouseId: string | 'ALL') => void;
  setLocationId: (locationId: string | 'ALL') => void;
  setCategoryId: (categoryId: string | 'ALL') => void;
  setStockStatus: (status: string | 'ALL') => void;
  setStockLevel: (level: StockLevelFilter) => void;
  setLowStockOnly: (val: boolean) => void;
  setOutOfStockOnly: (val: boolean) => void;
  setIncludeInactiveWarehouses: (val: boolean) => void;
  setSort: (sortBy: StockBalanceSortBy, sortOrder: StockBalanceSortOrder) => void;
  setPage: (page: number) => void;
  setPageSize: (pageSize: number) => void;
  setViewMode: (mode: 'compact' | 'detailed') => void;
  setFilterDrawerOpen: (open: boolean) => void;
  setAdvancedFiltersOpen: (open: boolean) => void;
  setSelectedBalance: (balance: StockBalanceDTO | null) => void;
  resetFilters: () => void;
}

export const useStockBalancesStore = create<StockBalancesStoreState>((set) => ({
  search: '',
  branchId: 'ALL',
  warehouseId: 'ALL',
  locationId: 'ALL',
  categoryId: 'ALL',
  stockStatus: 'ALL',
  stockLevel: 'ALL',
  lowStockOnly: false,
  outOfStockOnly: false,
  includeInactiveWarehouses: false,
  sortBy: 'updatedAt',
  sortOrder: 'desc',
  page: 1,
  pageSize: 50,
  viewMode: 'compact',
  isFilterDrawerOpen: false,
  isAdvancedFiltersOpen: false,
  selectedBalance: null,

  setSearch: (search) => set({ search, page: 1 }),
  setBranchId: (branchId) =>
    set({
      branchId,
      warehouseId: 'ALL',
      locationId: 'ALL',
      page: 1,
    }),
  setWarehouseId: (warehouseId) =>
    set({
      warehouseId,
      locationId: 'ALL',
      page: 1,
    }),
  setLocationId: (locationId) => set({ locationId, page: 1 }),
  setCategoryId: (categoryId) => set({ categoryId, page: 1 }),
  setStockStatus: (stockStatus) => set({ stockStatus, page: 1 }),
  setStockLevel: (stockLevel) =>
    set({
      stockLevel,
      lowStockOnly: stockLevel === 'LOW_STOCK',
      outOfStockOnly: stockLevel === 'OUT_OF_STOCK',
      page: 1,
    }),
  setLowStockOnly: (lowStockOnly) =>
    set({
      lowStockOnly,
      outOfStockOnly: false,
      stockLevel: lowStockOnly ? 'LOW_STOCK' : 'ALL',
      page: 1,
    }),
  setOutOfStockOnly: (outOfStockOnly) =>
    set({
      outOfStockOnly,
      lowStockOnly: false,
      stockLevel: outOfStockOnly ? 'OUT_OF_STOCK' : 'ALL',
      page: 1,
    }),
  setIncludeInactiveWarehouses: (includeInactiveWarehouses) =>
    set({
      includeInactiveWarehouses,
      warehouseId: 'ALL',
      locationId: 'ALL',
      page: 1,
    }),
  setSort: (sortBy, sortOrder) => set({ sortBy, sortOrder, page: 1 }),
  setPage: (page) => set({ page }),
  setPageSize: (pageSize) => set({ pageSize, page: 1 }),
  setViewMode: (viewMode) => set({ viewMode }),
  setFilterDrawerOpen: (isFilterDrawerOpen) => set({ isFilterDrawerOpen }),
  setAdvancedFiltersOpen: (isAdvancedFiltersOpen) => set({ isAdvancedFiltersOpen }),
  setSelectedBalance: (selectedBalance) => set({ selectedBalance }),
  resetFilters: () =>
    set({
      search: '',
      branchId: 'ALL',
      warehouseId: 'ALL',
      locationId: 'ALL',
      categoryId: 'ALL',
      stockStatus: 'ALL',
      stockLevel: 'ALL',
      lowStockOnly: false,
      outOfStockOnly: false,
      includeInactiveWarehouses: false,
      page: 1,
    }),
}));
