/**
 * Server-Side Rate-Limit Middleware & Response Helpers
 *
 * Enforces tiered rate limits at the TanStack Start HTTP entry (`src/server.ts`)
 * and inside auth server functions, emitting standard RateLimit/Retry-After headers
 * and throttled security audit logs.
 *
 * @module lib/rate-limit/middleware.server
 */

import { applySecurityHeaders } from '@/lib/security/headers'
import { logSecurityEvent } from '@/modules/rbac/services/audit.server'
import { extractActorIdentifier, hashIdentifier, normalizeIp } from './identity.server'
import {
  getPolicyConfig,
  isRateLimitingEnabled,
  parsePositiveIntEnv,
  resolveRequestPolicy,
  shouldTrustProxy,
} from './policies.server'
import { getRateLimitStore } from './store.server'
import type { RateLimitDecision, RateLimitErrorPayload } from './types'

const AUDIT_THROTTLE_MS = 60_000
const AUDIT_THROTTLE_MAX_KEYS = 2_000
const lastAuditLoggedAt = new Map<string, number>()

function shouldLogAuditBlock(bucketKey: string, nowMs: number): boolean {
  const lastAt = lastAuditLoggedAt.get(bucketKey)
  if (lastAt !== undefined && nowMs - lastAt < AUDIT_THROTTLE_MS) {
    return false
  }
  if (lastAuditLoggedAt.size >= AUDIT_THROTTLE_MAX_KEYS) {
    const oldest = lastAuditLoggedAt.keys().next().value
    if (oldest !== undefined) {
      lastAuditLoggedAt.delete(oldest)
    }
  }
  lastAuditLoggedAt.set(bucketKey, nowMs)
  return true
}

function recordRateLimitAuditEvent(params: {
  bucketKey: string
  targetEntityType: 'RATE_LIMIT' | 'AUTH'
  targetEntityId: string
  ipAddress: string | null
  userAgent: string | null
  decision: RateLimitDecision
  nowMs: number
}): void {
  if (!shouldLogAuditBlock(params.bucketKey, params.nowMs)) {
    return
  }

  void logSecurityEvent({
    eventType: 'RATE_LIMIT_EXCEEDED',
    targetEntityType: params.targetEntityType,
    targetEntityId: params.targetEntityId,
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    newValues: {
      policy: params.decision.policyId,
      limit: params.decision.limit,
      retryAfterSeconds: params.decision.retryAfterSeconds,
    },
    reason: `Rate limit exceeded on policy ${params.decision.policyId}`,
  }).catch(() => {
    // Non-blocking audit logging: never block 429 response if DB is unavailable
  })
}

export function applyRateLimitHeaders(
  headers: Headers,
  decision: RateLimitDecision,
  nowMs: number = Date.now(),
): Headers {
  const deltaResetSeconds = Math.max(1, Math.ceil((decision.resetAtMs - nowMs) / 1000))
  const epochResetSeconds = Math.ceil(decision.resetAtMs / 1000)

  headers.set('RateLimit-Limit', String(decision.limit))
  headers.set('RateLimit-Remaining', String(Math.max(0, decision.remaining)))
  headers.set('RateLimit-Reset', String(deltaResetSeconds))

  headers.set('X-RateLimit-Limit', String(decision.limit))
  headers.set('X-RateLimit-Remaining', String(Math.max(0, decision.remaining)))
  headers.set('X-RateLimit-Reset', String(epochResetSeconds))

  if (!decision.allowed) {
    headers.set('Retry-After', String(Math.max(1, decision.retryAfterSeconds)))
  }

  return headers
}

export function createRateLimitedResponse(
  decision: RateLimitDecision,
  opts?: { isHttps?: boolean; message?: string; nowMs?: number },
): Response {
  const retryAfterSeconds = Math.max(1, decision.retryAfterSeconds)
  const payload: RateLimitErrorPayload = {
    error:
      opts?.message ??
      `Too many requests. Please wait ${retryAfterSeconds} seconds before trying again.`,
    code: 'RATE_LIMITED',
    policy: decision.policyId,
    limit: decision.limit,
    remaining: 0,
    retryAfterSeconds,
    resetAt: new Date(decision.resetAtMs).toISOString(),
  }

  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
  })
  applySecurityHeaders(headers, { isHttps: opts?.isHttps })
  applyRateLimitHeaders(headers, decision, opts?.nowMs)

  return new Response(JSON.stringify(payload), {
    status: 429,
    headers,
  })
}

export interface RequestRateLimitResult {
  allowed: boolean
  decision: RateLimitDecision | null
  response?: Response
}

/**
 * Central HTTP request rate limiter invoked in `src/server.ts`.
 */
export async function enforceRequestRateLimit(
  request: Request,
  opts?: {
    isHttps?: boolean
    env?: Record<string, string | undefined>
    nowMs?: number
  },
): Promise<RequestRateLimitResult> {
  const env = opts?.env ?? (typeof process !== 'undefined' ? process.env : {})
  if (!isRateLimitingEnabled(env)) {
    return { allowed: true, decision: null }
  }

  let pathname: string
  try {
    pathname = new URL(request.url).pathname
  } catch {
    return { allowed: true, decision: null }
  }

  const policy = resolveRequestPolicy(pathname, request.method, env)
  if (!policy) {
    return { allowed: true, decision: null }
  }

  const nowMs = opts?.nowMs ?? Date.now()
  const trustProxy = shouldTrustProxy(env)
  const actor = extractActorIdentifier(request, trustProxy)
  const store = getRateLimitStore()

  const primaryBucketKey = `rl:${policy.id}:${actor.primaryKey}`
  let decision = await store.consume(
    primaryBucketKey,
    policy.maxRequests,
    policy.windowMs,
    policy.id,
    nowMs,
  )

  // Enforce a secondary IP ceiling on user-keyed requests to defeat token-rotation abuse
  if (policy.keyScope === 'user_or_ip' && actor.isUserKeyed) {
    const ceilingLimit = policy.maxRequests * (policy.ipCeilingMultiplier ?? 5)
    const ipCeilingKey = `rl:${policy.id}:ip_ceiling:${actor.ip}`
    const ipCeilingDecision = await store.consume(
      ipCeilingKey,
      ceilingLimit,
      policy.windowMs,
      policy.id,
      nowMs,
    )
    if (!ipCeilingDecision.allowed) {
      decision = ipCeilingDecision
    }
  }

  if (!decision.allowed) {
    recordRateLimitAuditEvent({
      bucketKey: decision.key ?? primaryBucketKey,
      targetEntityType: 'RATE_LIMIT',
      targetEntityId: pathname,
      ipAddress: actor.ip,
      userAgent: request.headers.get('user-agent'),
      decision,
      nowMs,
    })

    return {
      allowed: false,
      decision,
      response: createRateLimitedResponse(decision, {
        isHttps: opts?.isHttps,
        nowMs,
      }),
    }
  }

  return {
    allowed: true,
    decision,
  }
}

export type AuthRateLimitAction =
  | 'login'
  | 'forgot_password'
  | 'reset_password'
  | 'first_login_password'

/**
 * Dedicated brute-force & password-reset rate limiter for auth server functions.
 * Keys by both IP + normalized identifier (email/userId) and an IP-wide ceiling.
 */
export async function enforceAuthRateLimit(params: {
  action: AuthRateLimitAction
  ipAddress: string | null
  identifier?: string | null
  userAgent?: string | null
  env?: Record<string, string | undefined>
  nowMs?: number
}): Promise<RateLimitDecision> {
  const env = params.env ?? (typeof process !== 'undefined' ? process.env : {})
  const nowMs = params.nowMs ?? Date.now()
  const policyId = params.action === 'login' ? 'auth' : 'auth_reset'
  const policy = getPolicyConfig(policyId, env)

  if (!isRateLimitingEnabled(env)) {
    return {
      allowed: true,
      policyId,
      limit: policy.maxRequests,
      remaining: policy.maxRequests,
      resetAtMs: nowMs + policy.windowMs,
      retryAfterSeconds: 0,
    }
  }

  const store = getRateLimitStore()
  const ip = normalizeIp(params.ipAddress) ?? '127.0.0.1'
  const normalizedIdentifier = params.identifier?.trim().toLowerCase() || null

  const ipCeilingLimit =
    params.action === 'login'
      ? parsePositiveIntEnv(env, 'RATE_LIMIT_AUTH_IP_MAX', policy.maxRequests * 2)
      : policy.maxRequests * 2

  const ipBucketKey = `rl:${policyId}:${params.action}:ip:${ip}`
  let effectiveDecision = await store.consume(
    ipBucketKey,
    ipCeilingLimit,
    policy.windowMs,
    policyId,
    nowMs,
  )

  if (normalizedIdentifier) {
    const idBucketKey = `rl:${policyId}:${params.action}:id:${ip}:${hashIdentifier(normalizedIdentifier)}`
    const idDecision = await store.consume(
      idBucketKey,
      policy.maxRequests,
      policy.windowMs,
      policyId,
      nowMs,
    )
    if (!idDecision.allowed || (effectiveDecision.allowed && idDecision.remaining < effectiveDecision.remaining)) {
      effectiveDecision = idDecision
    }
  }

  if (!effectiveDecision.allowed) {
    recordRateLimitAuditEvent({
      bucketKey: effectiveDecision.key ?? ipBucketKey,
      targetEntityType: 'AUTH',
      targetEntityId: normalizedIdentifier ?? ip,
      ipAddress: ip,
      userAgent: params.userAgent ?? null,
      decision: effectiveDecision,
      nowMs,
    })
  }

  return effectiveDecision
}
