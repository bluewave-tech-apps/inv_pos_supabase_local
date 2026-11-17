/**
 * Stock Count Offline Queue Zustand Store
 * Buffers physical count entries when offline and synchronizes when network reconnects.
 * Feature: 019-stock-count-management (T034)
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { SubmitCountEntryInput } from '../schemas/count-entry.schema';

export interface QueuedCountEntry extends SubmitCountEntryInput {
  queueId: string;
  queuedAt: string;
  counterEmployeeId: string;
}

interface StockCountOfflineState {
  queuedEntries: QueuedCountEntry[];
  isSyncing: boolean;
  lastSyncAt: string | null;
  lastSyncError: string | null;

  // Actions
  enqueueEntry: (entry: SubmitCountEntryInput, counterEmployeeId: string) => void;
  removeQueuedEntry: (queueId: string) => void;
  clearQueue: () => void;
  setSyncing: (syncing: boolean) => void;
  setSyncSuccess: () => void;
  setSyncError: (error: string) => void;
}

export const useStockCountOfflineStore = create<StockCountOfflineState>()(
  persist(
    (set, get) => ({
      queuedEntries: [],
      isSyncing: false,
      lastSyncAt: null,
      lastSyncError: null,

      enqueueEntry: (entry, counterEmployeeId) =>
        set((state) => ({
          queuedEntries: [
            ...state.queuedEntries,
            {
              ...entry,
              queueId: `queue_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
              queuedAt: new Date().toISOString(),
              counterEmployeeId,
            },
          ],
        })),

      removeQueuedEntry: (queueId) =>
        set((state) => ({
          queuedEntries: state.queuedEntries.filter((e) => e.queueId !== queueId),
        })),

      clearQueue: () => set({ queuedEntries: [], lastSyncError: null }),

      setSyncing: (syncing) => set({ isSyncing: syncing }),

      setSyncSuccess: () =>
        set({
          isSyncing: false,
          lastSyncAt: new Date().toISOString(),
          lastSyncError: null,
        }),

      setSyncError: (error) =>
        set({
          isSyncing: false,
          lastSyncError: error,
        }),
    }),
    {
      name: 'stock-count-offline-cache',
    }
  )
);
