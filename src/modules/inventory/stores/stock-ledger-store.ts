/**
 * Zustand Store for Perpetual Inventory Ledger
 * Feature: 007-stock-balance-engine (US5 / T039)
 */

import { create } from 'zustand';

interface HistoricalAuditTarget {
  inventoryItemId: string;
  warehouseId: string;
  inventoryCode?: string;
  itemName?: string;
  warehouseName?: string;
}

interface StockLedgerStoreState {
  search: string;
  warehouseId: string | 'ALL';
  directionFilter: 'ALL' | 'IN' | 'OUT';
  stockStatusFilter: string | 'ALL';
  fromDate: string;
  toDate: string;
  selectedEntryId: string | null;
  isAuditDrawerOpen: boolean;
  isHistoricalModalOpen: boolean;
  historicalTarget: HistoricalAuditTarget | null;

  setSearch: (search: string) => void;
  setWarehouseId: (warehouseId: string | 'ALL') => void;
  setDirectionFilter: (direction: 'ALL' | 'IN' | 'OUT') => void;
  setStockStatusFilter: (status: string | 'ALL') => void;
  setDateRange: (fromDate: string, toDate: string) => void;
  setSelectedEntryId: (id: string | null) => void;
  setAuditDrawerOpen: (open: boolean) => void;
  setHistoricalModalOpen: (open: boolean) => void;
  setHistoricalTarget: (target: HistoricalAuditTarget | null) => void;
  resetFilters: () => void;
}

export const useStockLedgerStore = create<StockLedgerStoreState>((set) => ({
  search: '',
  warehouseId: 'ALL',
  directionFilter: 'ALL',
  stockStatusFilter: 'ALL',
  fromDate: '',
  toDate: '',
  selectedEntryId: null,
  isAuditDrawerOpen: false,
  isHistoricalModalOpen: false,
  historicalTarget: null,

  setSearch: (search) => set({ search }),
  setWarehouseId: (warehouseId) => set({ warehouseId }),
  setDirectionFilter: (directionFilter) => set({ directionFilter }),
  setStockStatusFilter: (stockStatusFilter) => set({ stockStatusFilter }),
  setDateRange: (fromDate, toDate) => set({ fromDate, toDate }),
  setSelectedEntryId: (selectedEntryId) => set({ selectedEntryId, isAuditDrawerOpen: !!selectedEntryId }),
  setAuditDrawerOpen: (isAuditDrawerOpen) => set({ isAuditDrawerOpen }),
  setHistoricalModalOpen: (isHistoricalModalOpen) => set({ isHistoricalModalOpen }),
  setHistoricalTarget: (historicalTarget) => set({ historicalTarget }),
  resetFilters: () =>
    set({
      search: '',
      warehouseId: 'ALL',
      directionFilter: 'ALL',
      stockStatusFilter: 'ALL',
      fromDate: '',
      toDate: '',
    }),
}));

