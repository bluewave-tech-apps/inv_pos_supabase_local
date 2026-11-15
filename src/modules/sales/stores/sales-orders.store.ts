/**
 * Zustand UI Store for Sales Orders Filters, Active Draft & Wizard Steps
 * Feature: 016-sales-management (T025)
 */

import { create } from 'zustand';

export interface DraftOrderLine {
  inventoryItemId: string;
  warehouseId: string;
  orderedQuantity: string;
  unitPrice: string;
  discountPercent: string;
  taxRate: string;
  itemName?: string;
  itemSku?: string;
}

export interface SalesOrdersFilterState {
  search: string;
  status: string;
  branchId: string;
  customerId: string;
  page: number;
  pageSize: number;
}

interface SalesOrdersStore {
  filters: SalesOrdersFilterState;
  wizardStep: number;
  activeDraft: {
    customerId: string;
    branchId: string;
    salesChannelId: string;
    salesTypeId: string;
    deliveryDate: string;
    notes: string;
    lines: DraftOrderLine[];
  };
  setFilters: (patch: Partial<SalesOrdersFilterState>) => void;
  resetFilters: () => void;
  setWizardStep: (step: number) => void;
  updateDraft: (patch: Partial<SalesOrdersStore['activeDraft']>) => void;
  addDraftLine: (line: DraftOrderLine) => void;
  removeDraftLine: (index: number) => void;
  resetDraft: () => void;
}

const DEFAULT_FILTERS: SalesOrdersFilterState = {
  search: '',
  status: '',
  branchId: '',
  customerId: '',
  page: 1,
  pageSize: 20,
};

const DEFAULT_DRAFT: SalesOrdersStore['activeDraft'] = {
  customerId: '',
  branchId: '',
  salesChannelId: '',
  salesTypeId: '',
  deliveryDate: '',
  notes: '',
  lines: [],
};

export const useSalesOrdersStore = create<SalesOrdersStore>((set) => ({
  filters: DEFAULT_FILTERS,
  wizardStep: 1,
  activeDraft: DEFAULT_DRAFT,
  setFilters: (patch) =>
    set((state) => ({
      filters: {
        ...state.filters,
        ...patch,
        page: patch.page ?? 1,
      },
    })),
  resetFilters: () => set({ filters: DEFAULT_FILTERS }),
  setWizardStep: (wizardStep) => set({ wizardStep }),
  updateDraft: (patch) =>
    set((state) => ({
      activeDraft: { ...state.activeDraft, ...patch },
    })),
  addDraftLine: (line) =>
    set((state) => ({
      activeDraft: {
        ...state.activeDraft,
        lines: [...state.activeDraft.lines, line],
      },
    })),
  removeDraftLine: (index) =>
    set((state) => ({
      activeDraft: {
        ...state.activeDraft,
        lines: state.activeDraft.lines.filter((_, idx) => idx !== index),
      },
    })),
  resetDraft: () => set({ activeDraft: DEFAULT_DRAFT, wizardStep: 1 }),
}));
