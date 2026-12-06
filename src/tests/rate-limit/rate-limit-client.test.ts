import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { mockToastWarning } = vi.hoisted(() => ({
  mockToastWarning: vi.fn(),
}))

vi.mock('sonner', () => ({
  toast: {
    warning: mockToastWarning,
    success: vi.fn(),
    error: vi.fn(),
  },
}))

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

import {
  extractRetryAfterSeconds,
  formatCountdown,
  isRateLimitError,
  parseRateLimitHeaders,
  RateLimitError,
} from '@/lib/rate-limit/types'
import {
  installGlobalRateLimitInterceptor,
  resetRateLimitInterceptorState,
  uninstallGlobalRateLimitInterceptor,
} from '@/lib/rate-limit/client-interceptor'
import { useRateLimitStore } from '@/stores/rate-limit.store'
import { computeQueryRetryDelay, shouldRetryQuery } from '@/router'
import { supabase } from '@/lib/supabase/client'
import { syncPosOfflineOperationsServerFn } from '@/modules/pos/api/pos-offline.api'
import { submitCountEntryServerFn } from '@/modules/stock-count/api/count-execution.server'
import { useAuthStore } from '@/modules/auth/hooks/useAuth'
import { usePosOfflineQueueStore } from '@/modules/pos/stores/pos-offline-queue.store'
import { useStockCountOfflineStore } from '@/modules/stock-count/stores/stock-count-offline.store'
import { useConnectivityStore } from '@/lib/pwa/connectivity'
import {
  runOfflineSyncCycle,
  useSyncOrchestratorStore,
} from '@/lib/pwa/sync-orchestrator'

describe('Frontend Rate-Limit Resilience, Interceptor, Query Backoff & Sync Pause', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useRateLimitStore.getState().reset()
    resetRateLimitInterceptorState()
    uninstallGlobalRateLimitInterceptor()
    useSyncOrchestratorStore.setState({
      isSyncing: false,
      lastSyncedAt: null,
      lastError: null,
      authRequired: false,
      rateLimitedUntil: null,
    })
  })

  afterEach(() => {
    uninstallGlobalRateLimitInterceptor()
    vi.unstubAllGlobals()
  })

  describe('Isomorphic helpers & header parsing', () => {
    it('parses RateLimit-* and Retry-After headers', () => {
      const headers = new Headers({
        'RateLimit-Limit': '90',
        'RateLimit-Remaining': '0',
        'RateLimit-Reset': '45',
        'Retry-After': '45',
      })
      const parsed = parseRateLimitHeaders(headers, 1_700_000_000_000)
      expect(parsed.limit).toBe(90)
      expect(parsed.remaining).toBe(0)
      expect(parsed.retryAfterSeconds).toBe(45)
      expect(parsed.resetAtMs).toBe(1_700_000_045_000)
    })

    it('identifies RateLimitError and formats countdowns', () => {
      const err = new RateLimitError('Rate limit', { retryAfterSeconds: 75 })
      expect(isRateLimitError(err)).toBe(true)
      expect(isRateLimitError({ status: 429 })).toBe(true)
      expect(isRateLimitError({ rateLimited: true })).toBe(true)
      expect(isRateLimitError(new Error('HTTP 429 Too Many Requests'))).toBe(true)
      expect(extractRetryAfterSeconds(err)).toBe(75)
      expect(formatCountdown(45)).toBe('45s')
      expect(formatCountdown(75)).toBe('01:15')
    })
  })

  describe('useRateLimitStore', () => {
    it('retains the longer cooldown on overlapping hits and cleans up expired entries', () => {
      const store = useRateLimitStore.getState()
      store.recordRateLimitHit({
        policyId: 'api_read',
        endpoint: '/api/customers',
        retryAfterSeconds: 40,
        nowMs: 1_000,
      })
      store.recordRateLimitHit({
        policyId: 'api_read',
        endpoint: '/api/products',
        retryAfterSeconds: 10,
        nowMs: 2_000,
      })

      const active = useRateLimitStore.getState().activeCooldown
      expect(active?.resetAtMs).toBe(41_000)

      store.dismissBanner(5_000)
      expect(useRateLimitStore.getState().bannerDismissedAtMs).toBe(5_000)

      store.clearExpired(50_000)
      expect(useRateLimitStore.getState().activeCooldown).toBeNull()
    })
  })

  describe('Global Browser Fetch Interceptor', () => {
    it('captures 429 on same-origin /api/* and /_serverFn*, deduplicates toasts, and skips external URLs', async () => {
      const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/api/customers')) {
          return new Response(
            JSON.stringify({
              error: 'Too many requests',
              code: 'RATE_LIMITED',
              policy: 'api_read',
              limit: 240,
              remaining: 0,
              retryAfterSeconds: 25,
              resetAt: new Date(Date.now() + 25_000).toISOString(),
            }),
            {
              status: 429,
              headers: {
                'Content-Type': 'application/json',
                'Retry-After': '25',
                'RateLimit-Limit': '240',
                'RateLimit-Remaining': '0',
              },
            },
          )
        }
        if (url.includes('/_serverFn/test')) {
          return new Response(JSON.stringify({ ok: true }), {
            status: 200,
            headers: {
              'RateLimit-Limit': '180',
              'RateLimit-Remaining': '179',
              'RateLimit-Reset': '60',
            },
          })
        }
        return new Response('external-ok', { status: 200 })
      })

      vi.stubGlobal('window', {
        location: { origin: 'https://pos.local' },
        fetch: mockFetch,
      })

      installGlobalRateLimitInterceptor()

      // 1. Same-origin /_serverFn updates quota snapshot
      await window.fetch('/_serverFn/test')
      expect(useRateLimitStore.getState().lastQuota?.remaining).toBe(179)

      // 2. Two parallel 429 responses on /api/customers emit only 1 deduplicated toast
      await Promise.all([
        window.fetch('/api/customers?page=1'),
        window.fetch('/api/customers?page=2'),
      ])
      expect(useRateLimitStore.getState().activeCooldown?.retryAfterSeconds).toBe(25)
      expect(mockToastWarning).toHaveBeenCalledTimes(1)

      // 3. External URL (e.g. Google Maps) is passed through untouched
      const extRes = await window.fetch('https://maps.googleapis.com/maps/api/js')
      expect(extRes.status).toBe(200)
    })
  })

  describe('TanStack Query 429 Retry & Backoff', () => {
    it('stops retry storms for >10s 429s and caps brief <=10s 429s to a single Retry-After attempt', () => {
      vi.stubGlobal('navigator', { onLine: true })

      const longLimit = new RateLimitError('Slow down', { retryAfterSeconds: 45 })
      expect(shouldRetryQuery(0, longLimit)).toBe(false)

      const shortLimit = new RateLimitError('Brief limit', { retryAfterSeconds: 4 })
      expect(shouldRetryQuery(0, shortLimit)).toBe(true)
      expect(shouldRetryQuery(1, shortLimit)).toBe(false)
      expect(computeQueryRetryDelay(0, shortLimit)).toBe(4350)
    })
  })

  describe('PWA Offline Sync Orchestrator 429 Pause', () => {
    it('pauses offline replay on 429 without marking queued POS or Stock Count operations as FAILED', async () => {
      useAuthStore.setState({
        isAuthenticated: true,
        user: { id: 'u-1', email: 'cashier@test.com' },
        employeeProfile: {
          id: 'emp-1',
          companyId: 'comp-1',
          fullName: 'Test Cashier',
        } as any,
      })
      useConnectivityStore.setState({
        status: 'online',
        isBrowserOnline: true,
        isServerReachable: true,
      })
      usePosOfflineQueueStore.setState({ operations: [], isSyncing: false })
      useStockCountOfflineStore.setState({ queuedEntries: [], isSyncing: false })

      usePosOfflineQueueStore.getState().enqueueOperation({
        localOperationId: 'op-rate-1',
        idempotencyKey: 'idem-rate-1',
        companyId: 'comp-1',
        posTerminalId: 'term-1',
        operationType: 'CHECKOUT',
        offlineCreatedAt: new Date().toISOString(),
        estimatedTotal: 99,
        payload: {},
      })

      useStockCountOfflineStore.getState().enqueueEntry(
        {
          sessionId: 'sess-1',
          taskId: 'task-1',
          productId: 'prod-1',
          countedQuantity: 5,
        } as any,
        'emp-1',
        'comp-1',
      )

      vi.mocked(supabase.auth.getSession).mockResolvedValue({
        data: { session: { access_token: 'valid-token' } },
        error: null,
      } as any)

      vi.mocked(syncPosOfflineOperationsServerFn).mockRejectedValue(
        new RateLimitError('Too many sync requests', { retryAfterSeconds: 20 }),
      )

      const summary = await runOfflineSyncCycle({
        skipHealthProbe: true,
        silent: true,
      })

      expect(summary.rateLimited).toBe(true)
      expect(summary.posFailed).toBe(0)
      expect(summary.stockCountFailed).toBe(0)
      expect(submitCountEntryServerFn).not.toHaveBeenCalled()
      // Operations remain safely QUEUED for automatic retry after cooldown
      expect(usePosOfflineQueueStore.getState().operations[0].status).toBe('QUEUED')
      expect(useStockCountOfflineStore.getState().queuedEntries[0].status).toBe('QUEUED')
      expect(useSyncOrchestratorStore.getState().rateLimitedUntil).toBeGreaterThan(
        Date.now(),
      )
    })
  })
})
