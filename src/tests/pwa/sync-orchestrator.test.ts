import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
    },
  },
}))

vi.mock('@/modules/pos/api/pos-offline.api', () => ({
  syncPosOfflineOperationsServerFn: vi.fn(),
}))

vi.mock('@/modules/stock-count/api/count-execution.server', () => ({
  submitCountEntryServerFn: vi.fn(),
}))

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  },
}))

import { supabase } from '@/lib/supabase/client'
import { syncPosOfflineOperationsServerFn } from '@/modules/pos/api/pos-offline.api'
import { submitCountEntryServerFn } from '@/modules/stock-count/api/count-execution.server'
import { useAuthStore } from '@/modules/auth/hooks/useAuth'
import { usePosOfflineQueueStore } from '@/modules/pos/stores/pos-offline-queue.store'
import { useStockCountOfflineStore } from '@/modules/stock-count/stores/stock-count-offline.store'
import { useConnectivityStore } from '@/lib/pwa/connectivity'
import { getPendingOfflineCounts, runOfflineSyncCycle } from '@/lib/pwa/sync-orchestrator'

describe('PWA Hybrid Sync Orchestrator', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.setState({
      isAuthenticated: true,
      user: { id: 'u-1', email: 'cashier@test.com' },
      employeeProfile: {
        id: 'emp-1',
        companyId: 'comp-1',
        fullName: 'Test Cashier',
        firstName: 'Test',
        lastName: 'Cashier',
        email: 'cashier@test.com',
      } as any,
    })
    usePosOfflineQueueStore.setState({ operations: [], isSyncing: false })
    useStockCountOfflineStore.setState({ queuedEntries: [], isSyncing: false })
    useConnectivityStore.setState({ status: 'online', isBrowserOnline: true, isServerReachable: true })
  })

  it('pauses cleanly with authRequired=true when Supabase session expired offline', async () => {
    usePosOfflineQueueStore.getState().enqueueOperation({
      localOperationId: 'op-1',
      idempotencyKey: 'idem-1',
      companyId: 'comp-1',
      posTerminalId: 'term-1',
      operationType: 'CHECKOUT',
      offlineCreatedAt: new Date().toISOString(),
      estimatedTotal: 50,
      payload: {},
    })

    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: { session: null },
      error: null,
    } as any)

    const summary = await runOfflineSyncCycle({ skipHealthProbe: true, silent: true })

    expect(summary.authRequired).toBe(true)
    expect(useConnectivityStore.getState().status).toBe('auth_required')
    // Queue item must NOT be dropped
    expect(usePosOfflineQueueStore.getState().operations).toHaveLength(1)
  })

  it('replays pending POS operations and Stock Count entries when online and authenticated', async () => {
    usePosOfflineQueueStore.getState().enqueueOperation({
      localOperationId: 'op-1',
      idempotencyKey: 'idem-1',
      companyId: 'comp-1',
      posTerminalId: 'term-1',
      operationType: 'CHECKOUT',
      offlineCreatedAt: new Date().toISOString(),
      estimatedTotal: 150,
      payload: { items: [] },
    })

    useStockCountOfflineStore.getState().enqueueEntry(
      {
        sessionId: 'sess-1',
        taskId: 'task-1',
        productId: 'prod-1',
        countedQuantity: 12,
      } as any,
      'emp-1',
      'comp-1'
    )

    vi.mocked(supabase.auth.getSession).mockResolvedValue({
      data: { session: { access_token: 'valid-token' } },
      error: null,
    } as any)

    vi.mocked(syncPosOfflineOperationsServerFn).mockResolvedValue({
      terminalId: 'term-1',
      processedCount: 1,
      syncedCount: 1,
      alreadySyncedCount: 0,
      conflictCount: 0,
      failedCount: 0,
      operations: [
        {
          localOperationId: 'op-1',
          status: 'SYNCED',
          syncedInvoiceId: 'inv-99',
          errorMessage: null,
        },
      ],
    } as any)

    vi.mocked(submitCountEntryServerFn).mockResolvedValue({ id: 'entry-1' } as any)

    const summary = await runOfflineSyncCycle({ skipHealthProbe: true, silent: true })

    expect(summary.skipped).toBe(false)
    expect(summary.posSynced).toBe(1)
    expect(summary.stockCountSynced).toBe(1)
    expect(getPendingOfflineCounts('comp-1').totalPending).toBe(0)
    expect(usePosOfflineQueueStore.getState().operations[0].status).toBe('SYNCED')
    expect(usePosOfflineQueueStore.getState().operations[0].syncedInvoiceId).toBe('inv-99')
    expect(useStockCountOfflineStore.getState().queuedEntries).toHaveLength(0)
  })
})
