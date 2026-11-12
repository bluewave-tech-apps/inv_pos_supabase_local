/**
 * Zustand Store: Destination Receiving & Damage Inspection State
 * Feature: 011-inventory-transfers (US5: T045)
 */

import { create } from 'zustand';

export interface ReceivingLineDraft {
  transferItemId: string;
  quantityReceivedGood: string;
  quantityReceivedDamaged: string;
  quantityShortageDeclared: string;
  destinationLocationId: string | null;
  damagedLocationId: string | null;
  batchId: string | null;
  barcodeScanned: string;
  serialNumbers: string[];
  damageReason: string;
  damagePhotoUrls: string[];
  notes: string;
}

export interface TransferReceivingState {
  activeTransferId: string | null;
  selectedDispatchId: string | null;
  isFinalReceiptForShipment: boolean;
  notes: string;
  lines: Record<string, ReceivingLineDraft>;
  initializeLines: (
    transferId: string,
    dispatchId: string | null,
    items: Array<{
      transferItemId: string;
      defaultGoodQty: string;
      batchId?: string | null;
    }>
  ) => void;
  setSelectedDispatchId: (dispatchId: string | null) => void;
  setIsFinalReceiptForShipment: (isFinal: boolean) => void;
  setNotes: (notes: string) => void;
  updateLine: (transferItemId: string, patch: Partial<ReceivingLineDraft>) => void;
  resetReceivingSession: () => void;
}

export const useTransferReceivingStore = create<TransferReceivingState>((set) => ({
  activeTransferId: null,
  selectedDispatchId: null,
  isFinalReceiptForShipment: false,
  notes: '',
  lines: {},

  initializeLines: (transferId, dispatchId, items) => {
    const map: Record<string, ReceivingLineDraft> = {};
    for (const item of items) {
      map[item.transferItemId] = {
        transferItemId: item.transferItemId,
        quantityReceivedGood: item.defaultGoodQty,
        quantityReceivedDamaged: '0.0000',
        quantityShortageDeclared: '0.0000',
        destinationLocationId: null,
        damagedLocationId: null,
        batchId: item.batchId ?? null,
        barcodeScanned: '',
        serialNumbers: [],
        damageReason: '',
        damagePhotoUrls: [],
        notes: '',
      };
    }
    set({
      activeTransferId: transferId,
      selectedDispatchId: dispatchId,
      isFinalReceiptForShipment: false,
      notes: '',
      lines: map,
    });
  },

  setSelectedDispatchId: (selectedDispatchId) => set({ selectedDispatchId }),
  setIsFinalReceiptForShipment: (isFinalReceiptForShipment) =>
    set({ isFinalReceiptForShipment }),
  setNotes: (notes) => set({ notes }),

  updateLine: (transferItemId, patch) =>
    set((state) => {
      const existing = state.lines[transferItemId];
      if (!existing) return state;
      return {
        lines: {
          ...state.lines,
          [transferItemId]: {
            ...existing,
            ...patch,
          },
        },
      };
    }),

  resetReceivingSession: () =>
    set({
      activeTransferId: null,
      selectedDispatchId: null,
      isFinalReceiptForShipment: false,
      notes: '',
      lines: {},
    }),
}));

