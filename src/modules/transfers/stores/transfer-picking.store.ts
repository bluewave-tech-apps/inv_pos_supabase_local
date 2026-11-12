/**
 * Client-Side Zustand Store for Warehouse Picker Scanning Sessions
 * Feature: 011-inventory-transfers (US3: T031)
 */

import { create } from 'zustand';
import { formatQty4, toTransferDecimal } from '../utils/transfer-math';

export interface PickingScanItemState {
  pickingItemId: string;
  inventoryItemId: string;
  inventoryCode: string;
  sku: string;
  quantityToPick: string;
  quantityPicked: string;
  barcodeScanned: string;
  locationId: string | null;
  locationCode: string | null;
  batchId: string | null;
  batchNumber: string | null;
  serialNumbers: string[];
  isBatchTracked: boolean;
  isSerialTracked: boolean;
}

export interface TransferPickingStoreState {
  activePickingId: string | null;
  pickingNumber: string | null;
  barcodeInput: string;
  serialInput: string;
  items: PickingScanItemState[];

  setActiveSession: (
    pickingId: string,
    pickingNumber: string,
    items: PickingScanItemState[]
  ) => void;
  setBarcodeInput: (barcode: string) => void;
  setSerialInput: (serial: string) => void;
  updateItemPickedQuantity: (pickingItemId: string, quantityPicked: string) => void;
  updateItemBatch: (pickingItemId: string, batchId: string | null, batchNumber: string | null) => void;
  addSerialToItem: (pickingItemId: string, serialNumber: string) => void;
  removeSerialFromItem: (pickingItemId: string, serialNumber: string) => void;
  resetSession: () => void;
  getCompletionPercentage: () => number;
}

export const useTransferPickingStore = create<TransferPickingStoreState>((set, get) => ({
  activePickingId: null,
  pickingNumber: null,
  barcodeInput: '',
  serialInput: '',
  items: [],

  setActiveSession: (activePickingId, pickingNumber, items) =>
    set({ activePickingId, pickingNumber, items }),

  setBarcodeInput: (barcodeInput) => set({ barcodeInput }),
  setSerialInput: (serialInput) => set({ serialInput }),

  updateItemPickedQuantity: (pickingItemId, quantityPicked) =>
    set((state) => ({
      items: state.items.map((item) =>
        item.pickingItemId === pickingItemId
          ? { ...item, quantityPicked: formatQty4(quantityPicked) }
          : item
      ),
    })),

  updateItemBatch: (pickingItemId, batchId, batchNumber) =>
    set((state) => ({
      items: state.items.map((item) =>
        item.pickingItemId === pickingItemId ? { ...item, batchId, batchNumber } : item
      ),
    })),

  addSerialToItem: (pickingItemId, serialNumber) =>
    set((state) => ({
      items: state.items.map((item) => {
        if (item.pickingItemId !== pickingItemId) return item;
        const trimmed = serialNumber.trim();
        if (!trimmed || item.serialNumbers.includes(trimmed)) return item;
        const nextSerials = [...item.serialNumbers, trimmed];
        return {
          ...item,
          serialNumbers: nextSerials,
          quantityPicked: formatQty4(nextSerials.length),
        };
      }),
    })),

  removeSerialFromItem: (pickingItemId, serialNumber) =>
    set((state) => ({
      items: state.items.map((item) => {
        if (item.pickingItemId !== pickingItemId) return item;
        const nextSerials = item.serialNumbers.filter((s) => s !== serialNumber);
        return {
          ...item,
          serialNumbers: nextSerials,
          quantityPicked: formatQty4(nextSerials.length),
        };
      }),
    })),

  resetSession: () =>
    set({
      activePickingId: null,
      pickingNumber: null,
      barcodeInput: '',
      serialInput: '',
      items: [],
    }),

  getCompletionPercentage: () => {
    const items = get().items;
    if (items.length === 0) return 0;
    const totalToPick = items.reduce(
      (acc, i) => acc.plus(toTransferDecimal(i.quantityToPick)),
      toTransferDecimal(0)
    );
    if (totalToPick.lessThanOrEqualTo(0)) return 100;
    const totalPicked = items.reduce(
      (acc, i) => acc.plus(toTransferDecimal(i.quantityPicked)),
      toTransferDecimal(0)
    );
    return Math.min(100, Math.round(totalPicked.dividedBy(totalToPick).times(100).toNumber()));
  },
}));

