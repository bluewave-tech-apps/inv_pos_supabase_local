/**
 * Client-Side Persistent Offline POS Queue Store (US7: T056)
 *
 * Persists queued offline CHECKOUT and CASH_MOVEMENT operations in localStorage,
 * tracks online/offline browser connectivity, and replays batches idempotently
 * via `syncPosOfflineOperationsServerFn`.
 */

import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { createIdbZustandStorage } from '@/lib/pwa/idb'
import { requestBackgroundSync } from '@/lib/pwa/register-sw'
import type { PosJsonObject } from '../types/pos.types'

export interface LocalQueuedOfflineOperation {
  localOperationId: string
  idempotencyKey: string
  companyId?: string | null
  posTerminalId: string
  posDeviceId?: string | null
  operationType: 'CHECKOUT' | 'CASH_MOVEMENT'
  offlineCreatedAt: string
  estimatedTotal: number
  payload: PosJsonObject
  status: 'QUEUED' | 'SYNCING' | 'SYNCED' | 'CONFLICT' | 'FAILED'
  lastError?: string | null
  syncedInvoiceId?: string | null
}

interface PosOfflineQueueState {
  isOnline: boolean
  isSyncing: boolean
  lastSyncedAt: string | null
  lastSyncError: string | null
  operations: LocalQueuedOfflineOperation[]
  setOnlineStatus: (online: boolean) => void
  setSyncing: (syncing: boolean) => void
  setLastSyncResult: (timestamp: string, error?: string | null) => void
  enqueueOperation: (
    op: Omit<LocalQueuedOfflineOperation, 'status' | 'lastError' | 'syncedInvoiceId'>
  ) => void
  markOperationResult: (
    localOperationId: string,
    update: {
      status: LocalQueuedOfflineOperation['status']
      lastError?: string | null
      syncedInvoiceId?: string | null
    }
  ) => void
  removeSyncedOperations: () => void
  removeOperation: (localOperationId: string) => void
  clearTerminalQueue: (terminalId: string) => void
}

export const usePosOfflineQueueStore = create<PosOfflineQueueState>()(
  persist(
    (set) => ({
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      isSyncing: false,
      lastSyncedAt: null,
      lastSyncError: null,
      operations: [],

      setOnlineStatus: (online) => set({ isOnline: online }),

      setSyncing: (syncing) => set({ isSyncing: syncing }),

      setLastSyncResult: (timestamp, error = null) =>
        set({ lastSyncedAt: timestamp, lastSyncError: error }),

      enqueueOperation: (op) => {
        set((state) => {
          const exists = state.operations.some(
            (item) =>
              item.idempotencyKey === op.idempotencyKey ||
              (item.posTerminalId === op.posTerminalId &&
                item.localOperationId === op.localOperationId)
          )
          if (exists) return state
          return {
            operations: [
              ...state.operations,
              {
                ...op,
                status: 'QUEUED',
                lastError: null,
                syncedInvoiceId: null,
              },
            ],
          }
        })
        void requestBackgroundSync()
      },

      markOperationResult: (localOperationId, update) =>
        set((state) => ({
          operations: state.operations.map((item) =>
            item.localOperationId === localOperationId ? { ...item, ...update } : item
          ),
        })),

      removeSyncedOperations: () =>
        set((state) => ({
          operations: state.operations.filter((item) => item.status !== 'SYNCED'),
        })),

      removeOperation: (localOperationId) =>
        set((state) => ({
          operations: state.operations.filter((item) => item.localOperationId !== localOperationId),
        })),

      clearTerminalQueue: (terminalId) =>
        set((state) => ({
          operations: state.operations.filter((item) => item.posTerminalId !== terminalId),
        })),
    }),
    {
      name: 'pos_offline_operations_queue_v1',
      storage: createJSONStorage(() =>
        createIdbZustandStorage('pos_offline_queue', 'pos_offline_operations_queue_v1')
      ),
    }
  )
)

