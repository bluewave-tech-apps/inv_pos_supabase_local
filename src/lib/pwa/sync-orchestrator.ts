/**
 * Hybrid Offline-to-Online Sync Orchestrator
 *
 * Coordinates automatic background & foreground replay for:
 * 1. POS offline operations (CHECKOUT, CASH_MOVEMENT) via `syncPosOfflineOperationsServerFn`
 * 2. Stock Count offline entries via `submitCountEntryServerFn`
 *
 * Features:
 * - Multi-tab mutex via Web Locks API (`navigator.locks`) + in-memory fallback
 * - Real reachability verification via `/api/health`
 * - Clean auth-expiry pause (sets `auth_required` without dropping queued data)
 * - Multi-tenant filtering by active `companyId`
 */

import { create } from 'zustand'
import { toast } from 'sonner'
import type { QueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import { useAuthStore } from '@/modules/auth/hooks/useAuth'
import { syncPosOfflineOperationsServerFn } from '@/modules/pos/api/pos-offline.api'
import { usePosOfflineQueueStore } from '@/modules/pos/stores/pos-offline-queue.store'
import { submitCountEntryServerFn } from '@/modules/stock-count/api/count-execution.server'
import { useStockCountOfflineStore } from '@/modules/stock-count/stores/stock-count-offline.store'
import {
  extractRetryAfterSeconds,
  isRateLimitError,
} from '@/lib/rate-limit/types'
import { probeServerHealth, useConnectivityStore } from './connectivity'

export interface SyncRunSummary {
  skipped: boolean
  reason?: string
  posSynced: number
  posConflicts: number
  posFailed: number
  stockCountSynced: number
  stockCountFailed: number
  authRequired: boolean
  rateLimited?: boolean
}

interface SyncOrchestratorState {
  isSyncing: boolean
  lastSyncedAt: string | null
  lastError: string | null
  authRequired: boolean
  rateLimitedUntil: number | null
  setSyncing: (syncing: boolean) => void
  setResult: (update: {
    lastSyncedAt?: string | null
    lastError?: string | null
    authRequired?: boolean
    rateLimitedUntil?: number | null
  }) => void
}

export const useSyncOrchestratorStore = create<SyncOrchestratorState>()((set) => ({
  isSyncing: false,
  lastSyncedAt: null,
  lastError: null,
  authRequired: false,
  rateLimitedUntil: null,
  setSyncing: (isSyncing) => set({ isSyncing }),
  setResult: (update) => set((state) => ({ ...state, ...update })),
}))

let inMemoryLock = false
let rateLimitRetryTimer: ReturnType<typeof setTimeout> | null = null

function scheduleRateLimitSyncRetry(
  delayMs: number,
  queryClient?: QueryClient,
): void {
  if (typeof window === 'undefined') return
  if (rateLimitRetryTimer) {
    clearTimeout(rateLimitRetryTimer)
    rateLimitRetryTimer = null
  }
  rateLimitRetryTimer = setTimeout(() => {
    rateLimitRetryTimer = null
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return
    }
    void runOfflineSyncCycle({ queryClient, silent: true })
  }, Math.max(1000, delayMs))
}

async function withSyncMutex<T>(fn: () => Promise<T>): Promise<T | null> {
  if (typeof navigator !== 'undefined' && 'locks' in navigator && navigator.locks?.request) {
    return navigator.locks.request(
      'invpos-offline-sync-mutex',
      { ifAvailable: true },
      async (lock) => {
        if (!lock) return null
        return await fn()
      }
    )
  }

  if (inMemoryLock) return null
  inMemoryLock = true
  try {
    return await fn()
  } finally {
    inMemoryLock = false
  }
}

function isAuthError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase()
  return (
    msg.includes('unauthorized') ||
    msg.includes('not authenticated') ||
    msg.includes('jwt expired') ||
    msg.includes('invalid token') ||
    msg.includes('401')
  )
}

export function getPendingOfflineCounts(activeCompanyId?: string | null): {
  posPending: number
  posConflicts: number
  stockCountPending: number
  totalPending: number
} {
  const posOps = usePosOfflineQueueStore.getState().operations
  const scEntries = useStockCountOfflineStore.getState().queuedEntries

  const scopedPos = activeCompanyId
    ? posOps.filter((op) => Boolean(op.companyId) && op.companyId === activeCompanyId)
    : []

  const scopedSc = activeCompanyId
    ? scEntries.filter((e) => Boolean(e.companyId) && e.companyId === activeCompanyId)
    : []

  const posPending = scopedPos.filter(
    (op) => op.status === 'QUEUED' || op.status === 'FAILED'
  ).length
  const posConflicts = scopedPos.filter((op) => op.status === 'CONFLICT').length
  const stockCountPending = scopedSc.filter((e) => e.status !== 'SYNCED').length

  return {
    posPending,
    posConflicts,
    stockCountPending,
    totalPending: posPending + stockCountPending,
  }
}

export async function runOfflineSyncCycle(options?: {
  queryClient?: QueryClient
  silent?: boolean
  skipHealthProbe?: boolean
}): Promise<SyncRunSummary> {
  const emptyResult = (reason: string): SyncRunSummary => ({
    skipped: true,
    reason,
    posSynced: 0,
    posConflicts: 0,
    posFailed: 0,
    stockCountSynced: 0,
    stockCountFailed: 0,
    authRequired: false,
  })

  const lockedResult = await withSyncMutex(async (): Promise<SyncRunSummary> => {
    const authState = useAuthStore.getState()
    const activeCompanyId =
      authState.employeeProfile?.companyId ?? authState.employeeProfile?.primaryBranchId ?? null
    const counts = getPendingOfflineCounts(activeCompanyId)

    if (counts.totalPending === 0) {
      return emptyResult('no_pending_operations')
    }

    const rateLimitedUntil = useSyncOrchestratorStore.getState().rateLimitedUntil
    if (rateLimitedUntil && rateLimitedUntil > Date.now()) {
      return {
        ...emptyResult('rate_limited'),
        rateLimited: true,
      }
    }

    if (!options?.skipHealthProbe) {
      const reachable = await probeServerHealth()
      if (!reachable) {
        return emptyResult('server_unreachable')
      }
    }

    // Verify Supabase session is still valid before replaying mutations
    try {
      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession()
      if (sessionErr || !sessionData.session) {
        useSyncOrchestratorStore.getState().setResult({ authRequired: true })
        useConnectivityStore.getState().setStatus('auth_required')
        if (!options?.silent) {
          toast.warning('Session expired while offline. Please sign in to sync pending items.')
        }
        return {
          ...emptyResult('auth_required'),
          skipped: false,
          authRequired: true,
        }
      }
    } catch {
      // If session check itself throws network error, defer gracefully
      return emptyResult('session_check_failed')
    }

    useSyncOrchestratorStore.getState().setSyncing(true)
    usePosOfflineQueueStore.getState().setSyncing(true)
    useStockCountOfflineStore.getState().setSyncing(true)

    let posSynced = 0
    let posConflicts = 0
    let posFailed = 0
    let stockCountSynced = 0
    let stockCountFailed = 0
    let authRequired = false
    let rateLimited = false
    let rateLimitRetrySeconds = 0
    let lastError: string | null = null

    try {
      // 1. Replay POS offline operations grouped by terminalId
      const posStore = usePosOfflineQueueStore.getState()
      const pendingPos = activeCompanyId
        ? posStore.operations.filter(
            (op) =>
              (op.status === 'QUEUED' || op.status === 'FAILED') &&
              Boolean(op.companyId) &&
              op.companyId === activeCompanyId
          )
        : []

      if (pendingPos.length > 0) {
        const byTerminal = new Map<string, typeof pendingPos>()
        for (const op of pendingPos) {
          const list = byTerminal.get(op.posTerminalId) ?? []
          list.push(op)
          byTerminal.set(op.posTerminalId, list)
        }

        for (const [terminalId, ops] of byTerminal.entries()) {
          try {
            const res = await syncPosOfflineOperationsServerFn({
              data: {
                posTerminalId: terminalId,
                posDeviceId: ops[0]?.posDeviceId ?? null,
                operations: ops.map((o) => ({
                  localOperationId: o.localOperationId,
                  idempotencyKey: o.idempotencyKey,
                  operationType: o.operationType,
                  offlineCreatedAt: o.offlineCreatedAt,
                  payload: o.payload,
                })),
              },
            })

            for (const rOp of res.operations) {
              const mappedStatus =
                rOp.status === 'SYNCED' || rOp.status === 'RESOLVED'
                  ? 'SYNCED'
                  : rOp.status === 'CONFLICT'
                    ? 'CONFLICT'
                    : 'FAILED'

              posStore.markOperationResult(rOp.localOperationId, {
                status: mappedStatus,
                lastError: rOp.errorMessage ?? null,
                syncedInvoiceId: rOp.syncedInvoiceId ?? null,
              })

              if (mappedStatus === 'SYNCED') posSynced += 1
              else if (mappedStatus === 'CONFLICT') posConflicts += 1
              else posFailed += 1
            }
          } catch (err) {
            if (isAuthError(err)) {
              authRequired = true
              break
            }
            if (isRateLimitError(err)) {
              rateLimited = true
              rateLimitRetrySeconds = extractRetryAfterSeconds(err, 30)
              lastError =
                'Sync paused due to rate limit. Queued items are safe and will retry automatically.'
              break
            }
            lastError = err instanceof Error ? err.message : 'POS offline sync failed'
            posFailed += ops.length
          }
        }
      }

      // 2. Replay Stock Count offline entries
      if (!authRequired && !rateLimited) {
        const scStore = useStockCountOfflineStore.getState()
        const pendingSc = activeCompanyId
          ? scStore.queuedEntries.filter(
              (e) =>
                e.status !== 'SYNCED' &&
                Boolean(e.companyId) &&
                e.companyId === activeCompanyId
            )
          : []

        for (const entry of pendingSc) {
          try {
            const {
              queueId,
              queuedAt: _queuedAt,
              counterEmployeeId,
              companyId: _cid,
              status: _st,
              lastError: _err,
              ...submitInput
            } = entry

            await submitCountEntryServerFn({
              data: {
                data: submitInput,
                counterEmployeeId,
              },
            })
            scStore.removeQueuedEntry(queueId)
            stockCountSynced += 1
          } catch (err) {
            if (isAuthError(err)) {
              authRequired = true
              break
            }
            if (isRateLimitError(err)) {
              rateLimited = true
              rateLimitRetrySeconds = extractRetryAfterSeconds(err, 30)
              lastError =
                'Sync paused due to rate limit. Queued items are safe and will retry automatically.'
              break
            }
            const msg = err instanceof Error ? err.message : 'Stock count sync failed'
            lastError = msg
            scStore.markEntryFailed(entry.queueId, msg)
            stockCountFailed += 1
          }
        }
      }

      const now = new Date().toISOString()
      usePosOfflineQueueStore.getState().setLastSyncResult(now, lastError)
      if (stockCountFailed === 0 && stockCountSynced > 0) {
        useStockCountOfflineStore.getState().setSyncSuccess()
      } else if (lastError) {
        useStockCountOfflineStore.getState().setSyncError(lastError)
      }

      useSyncOrchestratorStore.getState().setResult({
        lastSyncedAt: now,
        lastError,
        authRequired,
        rateLimitedUntil: rateLimited
          ? Date.now() + rateLimitRetrySeconds * 1000
          : null,
      })

      if (rateLimited) {
        scheduleRateLimitSyncRetry(
          (rateLimitRetrySeconds + 1) * 1000,
          options?.queryClient,
        )
        if (!options?.silent) {
          toast.warning(
            `Offline sync paused for ${rateLimitRetrySeconds}s due to rate limit. Queued items are safe.`,
          )
        }
      } else if (authRequired) {
        useConnectivityStore.getState().setStatus('auth_required')
        if (!options?.silent) {
          toast.warning('Authentication expired. Sign in again to complete offline sync.')
        }
      } else {
        const totalSynced = posSynced + stockCountSynced
        if (totalSynced > 0) {
          options?.queryClient?.invalidateQueries({ queryKey: ['pos-offline-operations'] })
          options?.queryClient?.invalidateQueries({ queryKey: ['stock-count'] })
          if (!options?.silent) {
            toast.success(`Synced ${totalSynced} offline operation${totalSynced > 1 ? 's' : ''}.`)
          }
        }
        if (posConflicts > 0 && !options?.silent) {
          toast.warning(
            `${posConflicts} offline POS operation${posConflicts > 1 ? 's have' : ' has'} conflicts requiring supervisor review.`
          )
        }
      }

      return {
        skipped: false,
        posSynced,
        posConflicts,
        posFailed,
        stockCountSynced,
        stockCountFailed,
        authRequired,
        ...(rateLimited ? { rateLimited: true } : {}),
      }
    } finally {
      useSyncOrchestratorStore.getState().setSyncing(false)
      usePosOfflineQueueStore.getState().setSyncing(false)
      useStockCountOfflineStore.getState().setSyncing(false)
    }
  })

  return lockedResult ?? emptyResult('sync_already_in_progress')
}
