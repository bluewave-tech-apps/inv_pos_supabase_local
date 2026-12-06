import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { mockLogSecurityEvent } = vi.hoisted(() => ({
  mockLogSecurityEvent: vi.fn(async () => ({ id: 'audit-1', success: true })),
}))

vi.mock('@/modules/rbac/services/audit.server', () => ({
  logSecurityEvent: mockLogSecurityEvent,
}))

import {
  InMemorySlidingWindowStore,
  resetRateLimitStore,
} from '@/lib/rate-limit/store.server'
import {
  getPolicyConfig,
  isExemptPath,
  isRateLimitingEnabled,
  resolveRequestPolicy,
  shouldTrustProxy,
} from '@/lib/rate-limit/policies.server'
import {
  extractActorIdentifier,
  extractClientIp,
  extractJwtSubjectFromRequest,
} from '@/lib/rate-limit/identity.server'
import {
  applyRateLimitHeaders,
  enforceAuthRateLimit,
  enforceRequestRateLimit,
} from '@/lib/rate-limit/middleware.server'

function makeFakeJwt(sub: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
    'base64url',
  )
  const payload = Buffer.from(
    JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString('base64url')
  return `${header}.${payload}.fake-signature`
}

describe('Server Rate-Limit Engine, Policies, Identity & Middleware', () => {
  beforeEach(() => {
    resetRateLimitStore()
    mockLogSecurityEvent.mockClear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('InMemorySlidingWindowStore', () => {
    it('enforces weighted sliding-window limits and smooths window boundary bursts', () => {
      const store = new InMemorySlidingWindowStore(100)
      const windowMs = 60_000
      const baseWindow = 1_700_000_040_000 // aligned nicely
      const startOfWindow = Math.floor(baseWindow / windowMs) * windowMs

      // Consume all 5 requests near end of window 1 (at 90% elapsed)
      const nearEndMs = startOfWindow + 54_000
      for (let i = 0; i < 5; i++) {
        const d = store.consume('k1', 5, windowMs, 'api_read', nearEndMs)
        expect(d.allowed).toBe(true)
        expect(d.remaining).toBe(4 - i)
      }

      // 6th request in same window is denied
      const denied = store.consume('k1', 5, windowMs, 'api_read', nearEndMs)
      expect(denied.allowed).toBe(false)
      expect(denied.remaining).toBe(0)
      expect(denied.retryAfterSeconds).toBeGreaterThanOrEqual(1)

      // Immediately after crossing into window 2 (10% elapsed => 90% weight of prev 5 = 4.5):
      // weighted + 1 = 5.5 > 5, so fixed-window boundary spike is blocked!
      const earlyNextWindow = startOfWindow + windowMs + 6_000
      const boundaryBlocked = store.consume('k1', 5, windowMs, 'api_read', earlyNextWindow)
      expect(boundaryBlocked.allowed).toBe(false)

      // Halfway through window 2 (50% elapsed => 50% weight of prev 5 = 2.5):
      // weighted + 1 = 3.5 <= 5, allowed!
      const midNextWindow = startOfWindow + windowMs + 30_000
      const allowedMid = store.consume('k1', 5, windowMs, 'api_read', midNextWindow)
      expect(allowedMid.allowed).toBe(true)
    })

    it('evicts oldest keys when maxEntries LRU cap is exceeded', () => {
      const store = new InMemorySlidingWindowStore(3)
      const now = 1_700_000_000_000

      store.consume('key-a', 10, 60_000, 'api_read', now)
      store.consume('key-b', 10, 60_000, 'api_read', now)
      store.consume('key-c', 10, 60_000, 'api_read', now)
      // Touch key-a so key-b becomes oldest LRU
      store.consume('key-a', 10, 60_000, 'api_read', now)
      store.consume('key-d', 10, 60_000, 'api_read', now)

      const stats = store.getStats()
      expect(stats.size).toBe(3)
      expect(stats.evictedCount).toBeGreaterThanOrEqual(1)
      // key-b was evicted so its remaining count starts fresh (limit - 0 = 10)
      expect(store.peek('key-b', 10, 60_000, 'api_read', now).remaining).toBe(10)
    })
  })

  describe('Policies & Exemptions', () => {
    it('exempts health checks, ready checks, PWA static assets, and OPTIONS preflight', () => {
      expect(isExemptPath('/api/health', 'GET')).toBe(true)
      expect(isExemptPath('/api/ready', 'GET')).toBe(true)
      expect(isExemptPath('/assets/main-abc.js', 'GET')).toBe(true)
      expect(isExemptPath('/icons/icon-192.png', 'GET')).toBe(true)
      expect(isExemptPath('/sw.js', 'GET')).toBe(true)
      expect(isExemptPath('/manifest.webmanifest', 'GET')).toBe(true)
      expect(isExemptPath('/api/customers', 'OPTIONS')).toBe(true)

      expect(resolveRequestPolicy('/api/health', 'GET')).toBeNull()
      expect(resolveRequestPolicy('/api/customers', 'OPTIONS')).toBeNull()
    })

    it('routes all API & serverFn tiers accurately and respects env overrides', () => {
      expect(resolveRequestPolicy('/api/webhooks/fleetbase', 'POST')?.id).toBe('webhook')
      expect(
        resolveRequestPolicy('/api/sales-channels/ch1/webhooks/orders', 'POST')?.id,
      ).toBe('webhook')
      expect(resolveRequestPolicy('/api/customers/export', 'POST')?.id).toBe(
        'export_import',
      )
      expect(resolveRequestPolicy('/api/customers/import', 'POST')?.id).toBe(
        'export_import',
      )
      expect(
        resolveRequestPolicy('/api/sales-channels/ch1/listings/bulk-publish', 'POST')
          ?.id,
      ).toBe('export_import')
      expect(resolveRequestPolicy('/api/pos/sales', 'POST')?.id).toBe('pos_sync')
      expect(resolveRequestPolicy('/api/stock-count/offline/sync', 'POST')?.id).toBe(
        'pos_sync',
      )
      expect(resolveRequestPolicy('/api/customers', 'POST')?.id).toBe('api_mutation')
      expect(resolveRequestPolicy('/api/customers', 'GET')?.id).toBe('api_read')
      expect(resolveRequestPolicy('/_serverFn/login', 'POST')?.id).toBe('server_fn')

      const env = {
        RATE_LIMIT_ENABLED: 'false',
        RATE_LIMIT_API_READ_MAX: '42',
        RATE_LIMIT_TRUST_PROXY: 'true',
      }
      expect(isRateLimitingEnabled(env)).toBe(false)
      expect(shouldTrustProxy(env)).toBe(true)
      expect(getPolicyConfig('api_read', env).maxRequests).toBe(42)
    })
  })

  describe('Identity Extraction & Proxy Trust', () => {
    it('ignores spoofed X-Forwarded-For when trustProxy=false and uses x-internal-remote-ip', () => {
      const req = new Request('https://pos.local/api/customers', {
        headers: {
          'x-forwarded-for': '9.9.9.9',
          'x-real-ip': '8.8.8.8',
          'x-internal-remote-ip': '::ffff:192.168.1.55',
        },
      })

      expect(extractClientIp(req, false)).toBe('192.168.1.55')
      expect(extractClientIp(req, true)).toBe('9.9.9.9')
    })

    it('extracts JWT subject UUID from Bearer header and Supabase SSR cookies', () => {
      const sub1 = '11111111-1111-4111-8111-111111111111'
      const bearerReq = new Request('https://pos.local/api/customers', {
        headers: { Authorization: `Bearer ${makeFakeJwt(sub1)}` },
      })
      expect(extractJwtSubjectFromRequest(bearerReq)).toBe(sub1)

      const sub2 = '22222222-2222-4222-8222-222222222222'
      const cookieVal = `base64-${Buffer.from(
        JSON.stringify({ access_token: makeFakeJwt(sub2) }),
      ).toString('base64')}`
      const cookieReq = new Request('https://pos.local/api/customers', {
        headers: { Cookie: `sb-local-auth-token=${cookieVal}` },
      })
      expect(extractJwtSubjectFromRequest(cookieReq)).toBe(sub2)

      const actor = extractActorIdentifier(cookieReq, false)
      expect(actor.isUserKeyed).toBe(true)
      expect(actor.primaryKey.startsWith('user:')).toBe(true)
    })
  })

  describe('Middleware Enforcement & Audit Logging', () => {
    it('gives distinct authenticated users behind one branch NAT IP independent quotas', async () => {
      const env = { RATE_LIMIT_API_READ_MAX: '2', RATE_LIMIT_TRUST_PROXY: 'false' }
      const userA = makeFakeJwt('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
      const userB = makeFakeJwt('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')

      const reqA = () =>
        new Request('https://pos.local/api/customers', {
          headers: {
            Authorization: `Bearer ${userA}`,
            'x-internal-remote-ip': '203.0.113.10',
          },
        })
      const reqB = () =>
        new Request('https://pos.local/api/customers', {
          headers: {
            Authorization: `Bearer ${userB}`,
            'x-internal-remote-ip': '203.0.113.10',
          },
        })

      expect((await enforceRequestRateLimit(reqA(), { env })).allowed).toBe(true)
      expect((await enforceRequestRateLimit(reqA(), { env })).allowed).toBe(true)
      const blockedA = await enforceRequestRateLimit(reqA(), { env })
      expect(blockedA.allowed).toBe(false)
      expect(blockedA.response?.status).toBe(429)

      // User B on the exact same branch IP still has full quota
      const allowedB = await enforceRequestRateLimit(reqB(), { env })
      expect(allowedB.allowed).toBe(true)
      expect(allowedB.decision?.remaining).toBe(1)
    })

    it('blocks fake Bearer token rotation via the 5x IP ceiling and emits standard 429 headers', async () => {
      const env = { RATE_LIMIT_API_READ_MAX: '2', RATE_LIMIT_TRUST_PROXY: 'false' }
      // IP ceiling = 2 * 5 = 10 requests total from one IP across rotating fake subs
      for (let i = 0; i < 10; i++) {
        const sub = `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`
        const res = await enforceRequestRateLimit(
          new Request('https://pos.local/api/customers', {
            headers: {
              Authorization: `Bearer ${makeFakeJwt(sub)}`,
              'x-internal-remote-ip': '198.51.100.77',
            },
          }),
          { env, isHttps: true },
        )
        expect(res.allowed).toBe(true)
      }

      const blocked = await enforceRequestRateLimit(
        new Request('https://pos.local/api/customers', {
          headers: {
            Authorization: `Bearer ${makeFakeJwt('99999999-9999-4999-8999-999999999999')}`,
            'x-internal-remote-ip': '198.51.100.77',
          },
        }),
        { env, isHttps: true },
      )

      expect(blocked.allowed).toBe(false)
      expect(blocked.response?.status).toBe(429)
      expect(blocked.response?.headers.get('Retry-After')).toBeTruthy()
      expect(blocked.response?.headers.get('RateLimit-Limit')).toBe('10')
      expect(blocked.response?.headers.get('X-RateLimit-Remaining')).toBe('0')
      expect(blocked.response?.headers.get('Cache-Control')).toContain('no-store')
      expect(blocked.response?.headers.get('X-Frame-Options')).toBe('DENY')

      const body = await blocked.response?.json()
      expect(body.code).toBe('RATE_LIMITED')
      expect(body.policy).toBe('api_read')
    })

    it('enforces auth brute-force lockout per IP+email and throttles security audit logs', async () => {
      const env = { RATE_LIMIT_AUTH_MAX: '2', RATE_LIMIT_AUTH_IP_MAX: '10' }

      const d1 = await enforceAuthRateLimit({
        action: 'login',
        ipAddress: '10.0.0.5',
        identifier: 'Cashier@Store.com',
        env,
        nowMs: 1_700_000_000_000,
      })
      const d2 = await enforceAuthRateLimit({
        action: 'login',
        ipAddress: '10.0.0.5',
        identifier: 'cashier@store.com',
        env,
        nowMs: 1_700_000_001_000,
      })
      const d3 = await enforceAuthRateLimit({
        action: 'login',
        ipAddress: '10.0.0.5',
        identifier: 'cashier@store.com',
        env,
        nowMs: 1_700_000_002_000,
      })
      const d4 = await enforceAuthRateLimit({
        action: 'login',
        ipAddress: '10.0.0.5',
        identifier: 'cashier@store.com',
        env,
        nowMs: 1_700_000_003_000,
      })

      expect(d1.allowed).toBe(true)
      expect(d2.allowed).toBe(true)
      expect(d3.allowed).toBe(false)
      expect(d4.allowed).toBe(false)
      // Throttled to 1 audit log per 60s window for the same bucket
      expect(mockLogSecurityEvent).toHaveBeenCalledTimes(1)
      expect(mockLogSecurityEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: 'RATE_LIMIT_EXCEEDED',
          targetEntityType: 'AUTH',
        }),
      )
    })

    it('applies RateLimit headers onto normal responses cleanly', () => {
      const headers = new Headers()
      applyRateLimitHeaders(
        headers,
        {
          allowed: true,
          policyId: 'api_read',
          limit: 240,
          remaining: 239,
          resetAtMs: 1_700_000_060_000,
          retryAfterSeconds: 0,
        },
        1_700_000_000_000,
      )
      expect(headers.get('RateLimit-Limit')).toBe('240')
      expect(headers.get('RateLimit-Remaining')).toBe('239')
      expect(headers.get('RateLimit-Reset')).toBe('60')
      expect(headers.get('Retry-After')).toBeNull()
    })
  })
})
