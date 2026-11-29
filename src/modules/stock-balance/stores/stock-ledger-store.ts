/**
 * Zustand Store for Perpetual Inventory Ledger & Stock Movements Workbench
 * Feature: 007-stock-balance-engine (US5 / T039) & 011-inventory-transfers
 */

import { create } from 'zustand';
import type {
  InventoryTransactionType,
  MovementCategory,
  StockStatus,
  TransitViewFilter,
} from '../types/stock-balance.types';

export interface HistoricalAuditTarget {
  inventoryItemId: string;
  warehouseId: string;
  locationId?: string | null;
  batchId?: string | null;
  stockStatus?: StockStatus;
  inventoryCode?: string;
  itemName?: string;
  warehouseName?: string;
  locationCode?: string | null;
  batchNumber?: string | null;
  timestamp?: string;
}

export interface ReversalTargetTransaction {
  id: string;
  transactionNumber: string;
  transactionType: string;
  warehouseName?: string;
  linesCount?: number;
}

interface StockLedgerStoreState {
  search: string;
  warehouseId: string | 'ALL';
  category: MovementCategory;
  transactionType: InventoryTransactionType | 'ALL';
  directionFilter: 'ALL' | 'IN' | 'OUT';
  stockStatusFilter: StockStatus | 'ALL';
  transitView: TransitViewFilter;
  fromDate: string;
  toDate: string;

  selectedEntryId: string | null;
  isAuditDrawerOpen: boolean;
  isHistoricalModalOpen: boolean;
  historicalTarget: HistoricalAuditTarget | null;
  isAdjustmentModalOpen: boolean;
  reversalTarget: ReversalTargetTransaction | null;

  setSearch: (search: string) => void;
  setWarehouseId: (warehouseId: string | 'ALL') => void;
  setCategory: (category: MovementCategory) => void;
  setTransactionType: (type: InventoryTransactionType | 'ALL') => void;
  setDirectionFilter: (direction: 'ALL' | 'IN' | 'OUT') => void;
  setStockStatusFilter: (status: StockStatus | 'ALL') => void;
  setTransitView: (transitView: TransitViewFilter) => void;
  setFromDate: (fromDate: string) => void;
  setToDate: (toDate: string) => void;
  setDateRange: (fromDate: string, toDate: string) => void;

  setSelectedEntryId: (id: string | null) => void;
  setAuditDrawerOpen: (open: boolean) => void;
  openHistoricalModal: (target: HistoricalAuditTarget | null) => void;
  setHistoricalModalOpen: (open: boolean) => void;
  setHistoricalTarget: (target: HistoricalAuditTarget | null) => void;
  setAdjustmentModalOpen: (open: boolean) => void;
  setReversalTarget: (target: ReversalTargetTransaction | null) => void;
  resetFilters: () => void;
}

export const useStockLedgerStore = create<StockLedgerStoreState>((set) => ({
  search: '',
  warehouseId: 'ALL',
  category: 'ALL',
  transactionType: 'ALL',
  directionFilter: 'ALL',
  stockStatusFilter: 'ALL',
  transitView: 'ALL',
  fromDate: '',
  toDate: '',

  selectedEntryId: null,
  isAuditDrawerOpen: false,
  isHistoricalModalOpen: false,
  historicalTarget: null,
  isAdjustmentModalOpen: false,
  reversalTarget: null,

  setSearch: (search) => set({ search }),
  setWarehouseId: (warehouseId) => set({ warehouseId }),
  setCategory: (category) => set({ category, transactionType: 'ALL' }),
  setTransactionType: (transactionType) => set({ transactionType }),
  setDirectionFilter: (directionFilter) => set({ directionFilter }),
  setStockStatusFilter: (stockStatusFilter) => set({ stockStatusFilter }),
  setTransitView: (transitView) => set({ transitView }),
  setFromDate: (fromDate) => set({ fromDate }),
  setToDate: (toDate) => set({ toDate }),
  setDateRange: (fromDate, toDate) => set({ fromDate, toDate }),

  setSelectedEntryId: (selectedEntryId) =>
    set({ selectedEntryId, isAuditDrawerOpen: Boolean(selectedEntryId) }),
  setAuditDrawerOpen: (isAuditDrawerOpen) =>
    set((state) => ({
      isAuditDrawerOpen,
      selectedEntryId: isAuditDrawerOpen ? state.selectedEntryId : null,
    })),
  openHistoricalModal: (historicalTarget) =>
    set({ historicalTarget, isHistoricalModalOpen: true }),
  setHistoricalModalOpen: (isHistoricalModalOpen) => set({ isHistoricalModalOpen }),
  setHistoricalTarget: (historicalTarget) => set({ historicalTarget }),
  setAdjustmentModalOpen: (isAdjustmentModalOpen) => set({ isAdjustmentModalOpen }),
  setReversalTarget: (reversalTarget) => set({ reversalTarget }),
  resetFilters: () =>
    set({
      search: '',
      warehouseId: 'ALL',
      category: 'ALL',
      transactionType: 'ALL',
      directionFilter: 'ALL',
      stockStatusFilter: 'ALL',
      transitView: 'ALL',
      fromDate: '',
      toDate: '',
    }),
}));
