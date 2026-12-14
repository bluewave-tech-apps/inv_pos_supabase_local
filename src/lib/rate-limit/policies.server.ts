/**
 * Server-Side Rate-Limit Policy Registry & Route Resolver
 *
 * Calibrated for enterprise Inventory & POS workloads with environment-variable
 * overrides for every tier.
 *
 * @module lib/rate-limit/policies.server
 */

import type { RateLimitPolicyConfig, RateLimitPolicyId } from './types'

const DEFAULT_POLICIES: Record<RateLimitPolicyId, RateLimitPolicyConfig> = {
  auth: {
    id: 'auth',
    maxRequests: 10,
    windowMs: 15 * 60_000,
    keyScope: 'ip_and_identifier',
  },
  auth_reset: {
    id: 'auth_reset',
    maxRequests: 5,
    windowMs: 15 * 60_000,
    keyScope: 'ip_and_identifier',
  },
  export_import: {
    id: 'export_import',
    maxRequests: 15,
    windowMs: 60_000,
    keyScope: 'user_or_ip',
    ipCeilingMultiplier: 5,
  },
  webhook: {
    id: 'webhook',
    maxRequests: 120,
    windowMs: 60_000,
    keyScope: 'ip',
  },
  pos_sync: {
    id: 'pos_sync',
    maxRequests: 180,
    windowMs: 60_000,
    keyScope: 'user_or_ip',
    ipCeilingMultiplier: 5,
  },
  api_mutation: {
    id: 'api_mutation',
    maxRequests: 90,
    windowMs: 60_000,
    keyScope: 'user_or_ip',
    ipCeilingMultiplier: 5,
  },
  api_read: {
    id: 'api_read',
    maxRequests: 240,
    windowMs: 60_000,
    keyScope: 'user_or_ip',
    ipCeilingMultiplier: 5,
  },
  server_fn: {
    id: 'server_fn',
    maxRequests: 180,
    windowMs: 60_000,
    keyScope: 'user_or_ip',
    ipCeilingMultiplier: 5,
  },
}

const EXEMPT_EXACT_PATHS = new Set([
  '/api/health',
  '/api/ready',
  '/sw.js',
  '/manifest.webmanifest',
  '/favicon.ico',
])

const EXEMPT_PREFIXES = ['/assets/', '/icons/']

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

function getEnv(env?: Record<string, string | undefined>): Record<string, string | undefined> {
  if (env) return env
  return typeof process !== 'undefined' ? process.env : {}
}

export function parsePositiveIntEnv(
  env: Record<string, string | undefined>,
  key: string,
  fallback: number,
): number {
  const raw = env[key]
  if (!raw) return fallback
  const parsed = Number(raw.trim())
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback
  return Math.floor(parsed)
}

export function isRateLimitingEnabled(
  env: Record<string, string | undefined> = getEnv(),
): boolean {
  const flag = env.RATE_LIMIT_ENABLED?.trim().toLowerCase()
  return flag !== 'false' && flag !== '0' && flag !== 'off'
}

export function shouldTrustProxy(
  env: Record<string, string | undefined> = getEnv(),
): boolean {
  const flag = env.RATE_LIMIT_TRUST_PROXY?.trim().toLowerCase()
  if (flag === 'true' || flag === '1') return true
  if (flag === 'false' || flag === '0') return false
  return env.NODE_ENV === 'production'
}

export function shouldTrustCloudflare(
  env: Record<string, string | undefined> = getEnv(),
): boolean {
  const flag = env.TRUST_CLOUDFLARE?.trim().toLowerCase()
  return flag === 'true' || flag === '1'
}

export function getTrustedProxyHops(
  env: Record<string, string | undefined> = getEnv(),
): number {
  const parsed = Number.parseInt(env.TRUSTED_PROXY_HOPS ?? '', 10)
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 10) {
    return parsed
  }
  return 1
}

export function getPolicyConfig(
  id: RateLimitPolicyId,
  env: Record<string, string | undefined> = getEnv(),
): RateLimitPolicyConfig {
  const base = DEFAULT_POLICIES[id]
  const prefix = `RATE_LIMIT_${id.toUpperCase()}`
  return {
    ...base,
    maxRequests: parsePositiveIntEnv(env, `${prefix}_MAX`, base.maxRequests),
    windowMs: parsePositiveIntEnv(env, `${prefix}_WINDOW_MS`, base.windowMs),
  }
}

export function isExemptPath(pathname: string, method: string): boolean {
  if (method.toUpperCase() === 'OPTIONS') {
    return true
  }
  if (EXEMPT_EXACT_PATHS.has(pathname)) {
    return true
  }
  for (const prefix of EXEMPT_PREFIXES) {
    if (pathname.startsWith(prefix)) {
      return true
    }
  }
  return false
}

export function resolveRequestPolicy(
  pathname: string,
  method: string,
  env: Record<string, string | undefined> = getEnv(),
): RateLimitPolicyConfig | null {
  const upperMethod = method.toUpperCase()
  if (isExemptPath(pathname, upperMethod)) {
    return null
  }

  if (pathname.startsWith('/_serverFn')) {
    return getPolicyConfig('server_fn', env)
  }

  if (!pathname.startsWith('/api/')) {
    return null
  }

  // 1. Webhooks (external callbacks)
  if (
    pathname.startsWith('/api/webhooks/') ||
    (pathname.startsWith('/api/sales-channels/') && pathname.includes('/webhooks/'))
  ) {
    return getPolicyConfig('webhook', env)
  }

  // 2. Heavy data exports, imports, and bulk operations
  if (
    pathname.includes('/export') ||
    pathname.includes('/import') ||
    pathname.endsWith('/bulk-publish')
  ) {
    return getPolicyConfig('export_import', env)
  }

  // 3. High-throughput POS terminal & offline sync endpoints
  if (
    pathname.startsWith('/api/pos/') ||
    pathname === '/api/stock-count/offline/sync'
  ) {
    return getPolicyConfig('pos_sync', env)
  }

  // 4. General API mutations vs reads
  if (MUTATION_METHODS.has(upperMethod)) {
    return getPolicyConfig('api_mutation', env)
  }

  return getPolicyConfig('api_read', env)
}
