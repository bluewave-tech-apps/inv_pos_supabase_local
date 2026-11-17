/**
 * Stock Count Scanner Zustand Store
 * Manages mobile scanner camera feed, barcode resolution, and entry pad state.
 * Feature: 019-stock-count-management (T034)
 */

import { create } from 'zustand';
import type { BlindCountTaskItemDTO } from '../types/stock-count.types';

export interface ScannerItemTarget {
  inventoryItemId: string;
  sku: string;
  productName: string;
  variantName?: string;
  barcode?: string;
  unitOfMeasure: string;
  requiresSerial: boolean;
  requiresBatch: boolean;
  locationId?: string | null;
  locationCode?: string | null;
  batchId?: string | null;
  batchNumber?: string | null;
}

interface StockCountScannerState {
  activeSessionId: string | null;
  cameraActive: boolean;
  isContinuousScan: boolean;
  lastScannedBarcode: string | null;
  activeItem: ScannerItemTarget | null;
  inputQuantity: string;
  scannedSerials: string[];
  recentEntries: Array<{
    inventoryItemId: string;
    productName: string;
    quantity: string;
    timestamp: string;
  }>;

  // Actions
  setActiveSessionId: (sessionId: string | null) => void;
  setCameraActive: (active: boolean) => void;
  setContinuousScan: (continuous: boolean) => void;
  setScannedBarcode: (barcode: string) => void;
  setActiveItem: (item: ScannerItemTarget | null) => void;
  setInputQuantity: (qty: string) => void;
  addScannedSerial: (serial: string) => void;
  removeScannedSerial: (serial: string) => void;
  recordRecentEntry: (entry: { inventoryItemId: string; productName: string; quantity: string }) => void;
  resetScanner: () => void;
}

export const useStockCountScannerStore = create<StockCountScannerState>((set) => ({
  activeSessionId: null,
  cameraActive: false,
  isContinuousScan: true,
  lastScannedBarcode: null,
  activeItem: null,
  inputQuantity: '1.0000',
  scannedSerials: [],
  recentEntries: [],

  setActiveSessionId: (sessionId) => set({ activeSessionId: sessionId }),
  setCameraActive: (active) => set({ cameraActive: active }),
  setContinuousScan: (continuous) => set({ isContinuousScan: continuous }),
  setScannedBarcode: (barcode) => set({ lastScannedBarcode: barcode }),
  setActiveItem: (item) =>
    set({
      activeItem: item,
      inputQuantity: '1.0000',
      scannedSerials: [],
    }),
  setInputQuantity: (qty) => set({ inputQuantity: qty }),
  addScannedSerial: (serial) =>
    set((state) => ({
      scannedSerials: state.scannedSerials.includes(serial)
        ? state.scannedSerials
        : [...state.scannedSerials, serial],
      inputQuantity: (state.scannedSerials.length + 1).toFixed(4),
    })),
  removeScannedSerial: (serial) =>
    set((state) => {
      const updated = state.scannedSerials.filter((s) => s !== serial);
      return {
        scannedSerials: updated,
        inputQuantity: updated.length.toFixed(4),
      };
    }),
  recordRecentEntry: (entry) =>
    set((state) => ({
      recentEntries: [
        { ...entry, timestamp: new Date().toLocaleTimeString() },
        ...state.recentEntries.slice(0, 19),
      ],
    })),
  resetScanner: () =>
    set({
      lastScannedBarcode: null,
      activeItem: null,
      inputQuantity: '1.0000',
      scannedSerials: [],
    }),
}));
