/**
 * Client-Side Zustand Store for Transfer Request Draft Builder
 * Feature: 011-inventory-transfers (US1: T017)
 */

import { create } from 'zustand';
import type { TransferPriority } from '../types/transfer.types';
import { formatQty4, formatCost4, calculateLineValuation, toTransferDecimal } from '../utils/transfer-math';

export interface TransferDraftLineState {
  inventoryItemId: string;
  inventoryCode: string;
  productName: string;
  sku: string;
  uomId: string;
  uomCode: string;
  quantityRequested: string;
  availableAtSource: string;
  unitCost: string;
  notes: string;
}

export interface TransferDraftStoreState {
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  priority: TransferPriority;
  expectedShipDate: string;
  expectedArrivalDate: string;
  reason: string;
  notes: string;
  lines: TransferDraftLineState[];

  setSourceWarehouse: (warehouseId: string) => void;
  setDestinationWarehouse: (warehouseId: string) => void;
  setPriority: (priority: TransferPriority) => void;
  setDates: (expectedShipDate: string, expectedArrivalDate: string) => void;
  setReason: (reason: string) => void;
  setNotes: (notes: string) => void;
  addOrUpdateLine: (line: TransferDraftLineState) => void;
  updateLineQuantity: (inventoryItemId: string, quantityRequested: string) => void;
  removeLine: (inventoryItemId: string) => void;
  resetDraft: () => void;
  getTotalQuantity: () => string;
  getTotalEstimatedValue: () => string;
}

const initialState = {
  sourceWarehouseId: '',
  destinationWarehouseId: '',
  priority: 'NORMAL' as TransferPriority,
  expectedShipDate: '',
  expectedArrivalDate: '',
  reason: '',
  notes: '',
  lines: [] as TransferDraftLineState[],
};

export const useTransferDraftStore = create<TransferDraftStoreState>((set, get) => ({
  ...initialState,

  setSourceWarehouse: (sourceWarehouseId) => set({ sourceWarehouseId }),
  setDestinationWarehouse: (destinationWarehouseId) => set({ destinationWarehouseId }),
  setPriority: (priority) => set({ priority }),
  setDates: (expectedShipDate, expectedArrivalDate) =>
    set({ expectedShipDate, expectedArrivalDate }),
  setReason: (reason) => set({ reason }),
  setNotes: (notes) => set({ notes }),

  addOrUpdateLine: (line) =>
    set((state) => {
      const idx = state.lines.findIndex((l) => l.inventoryItemId === line.inventoryItemId);
      if (idx >= 0) {
        const nextLines = [...state.lines];
        nextLines[idx] = {
          ...line,
          quantityRequested: formatQty4(line.quantityRequested),
          unitCost: formatCost4(line.unitCost),
        };
        return { lines: nextLines };
      }
      return {
        lines: [
          ...state.lines,
          {
            ...line,
            quantityRequested: formatQty4(line.quantityRequested),
            unitCost: formatCost4(line.unitCost),
          },
        ],
      };
    }),

  updateLineQuantity: (inventoryItemId, quantityRequested) =>
    set((state) => ({
      lines: state.lines.map((l) =>
        l.inventoryItemId === inventoryItemId
          ? { ...l, quantityRequested: formatQty4(quantityRequested) }
          : l
      ),
    })),

  removeLine: (inventoryItemId) =>
    set((state) => ({
      lines: state.lines.filter((l) => l.inventoryItemId !== inventoryItemId),
    })),

  resetDraft: () => set({ ...initialState, lines: [] }),

  getTotalQuantity: () => {
    const total = get().lines.reduce(
      (acc, l) => acc.plus(toTransferDecimal(l.quantityRequested)),
      toTransferDecimal(0)
    );
    return formatQty4(total);
  },

  getTotalEstimatedValue: () => {
    const total = get().lines.reduce(
      (acc, l) => acc.plus(toTransferDecimal(calculateLineValuation(l.quantityRequested, l.unitCost))),
      toTransferDecimal(0)
    );
    return formatCost4(total);
  },
}));

