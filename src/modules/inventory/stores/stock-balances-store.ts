/**
 * Zustand Store for Stock Balances Dashboard
 * Feature: 007-stock-balance-engine (US11 / T072)
 */

import { create } from 'zustand';
import type { StockBalanceDTO, StockStatus } from '../types/stock-balance.types';

interface StockBalancesStoreState {
  search: string;
  branchId: string | 'ALL';
  warehouseId: string | 'ALL';
  stockStatus: string | 'ALL';
  lowStockOnly: boolean;
  outOfStockOnly: boolean;
  page: number;
  pageSize: number;
  viewMode: 'compact' | 'detailed';
  isFilterDrawerOpen: boolean;
  selectedBalance: StockBalanceDTO | null;

  setSearch: (search: string) => void;
  setBranchId: (branchId: string | 'ALL') => void;
  setWarehouseId: (warehouseId: string | 'ALL') => void;
  setStockStatus: (status: string | 'ALL') => void;
  setLowStockOnly: (val: boolean) => void;
  setOutOfStockOnly: (val: boolean) => void;
  setPage: (page: number) => void;
  setPageSize: (pageSize: number) => void;
  setViewMode: (mode: 'compact' | 'detailed') => void;
  setFilterDrawerOpen: (open: boolean) => void;
  setSelectedBalance: (balance: StockBalanceDTO | null) => void;
  resetFilters: () => void;
}

export const useStockBalancesStore = create<StockBalancesStoreState>((set) => ({
  search: '',
  branchId: 'ALL',
  warehouseId: 'ALL',
  stockStatus: 'ALL',
  lowStockOnly: false,
  outOfStockOnly: false,
  page: 1,
  pageSize: 50,
  viewMode: 'compact',
  isFilterDrawerOpen: false,
  selectedBalance: null,

  setSearch: (search) => set({ search, page: 1 }),
  setBranchId: (branchId) => set({ branchId, page: 1 }),
  setWarehouseId: (warehouseId) => set({ warehouseId, page: 1 }),
  setStockStatus: (stockStatus) => set({ stockStatus, page: 1 }),
  setLowStockOnly: (lowStockOnly) => set({ lowStockOnly, page: 1 }),
  setOutOfStockOnly: (outOfStockOnly) => set({ outOfStockOnly, page: 1 }),
  setPage: (page) => set({ page }),
  setPageSize: (pageSize) => set({ pageSize, page: 1 }),
  setViewMode: (viewMode) => set({ viewMode }),
  setFilterDrawerOpen: (isFilterDrawerOpen) => set({ isFilterDrawerOpen }),
  setSelectedBalance: (selectedBalance) => set({ selectedBalance }),
  resetFilters: () =>
    set({
      search: '',
      branchId: 'ALL',
      warehouseId: 'ALL',
      stockStatus: 'ALL',
      lowStockOnly: false,
      outOfStockOnly: false,
      page: 1,
    }),
}));

