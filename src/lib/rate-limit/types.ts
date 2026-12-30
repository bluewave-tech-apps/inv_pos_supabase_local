/**
 * Isomorphic Rate Limiting Types, Errors & Header Parsers
 *
 * Safe to import from both client and server modules (zero Node/server dependencies).
 *
 * @module lib/rate-limit/types
 */

export type RateLimitPolicyId =
  | 'auth'
  | 'auth_reset'
  | 'export_import'
  | 'pos_sync'
  | 'webhook'
  | 'api_mutation'
  | 'api_read'
  | 'server_fn'

export type RateLimitKeyScope = 'user_or_ip' | 'ip' | 'ip_and_identifier'

export interface RateLimitPolicyConfig {
  id: RateLimitPolicyId
  maxRequests: number
  windowMs: number
  keyScope: RateLimitKeyScope
  ipCeilingMultiplier?: number
}

export interface RateLimitDecision {
  allowed: boolean
  policyId: RateLimitPolicyId
  limit: number
  remaining: number
  resetAtMs: number
  retryAfterSeconds: number
  key?: string
}

export interface RateLimitErrorPayload {
  error: string
  code: 'RATE_LIMITED'
  policy: RateLimitPolicyId
  limit: number
  remaining: 0
  retryAfterSeconds: number
  resetAt: string
}

export interface RateLimitQuotaSnapshot {
  limit: number
  remaining: number
  resetAtMs: number
  policyId?: RateLimitPolicyId
  updatedAtMs: number
}

export class RateLimitError extends Error {
  readonly status = 429 as const
  readonly code = 'RATE_LIMITED' as const
  readonly retryAfterSeconds: number
  readonly resetAtMs: number
  readonly policyId?: RateLimitPolicyId
  readonly limit?: number
  readonly remaining = 0 as const

  constructor(
    message: string,
    options?: {
      retryAfterSeconds?: number
      resetAtMs?: number
      policyId?: RateLimitPolicyId
      limit?: number
    },
  ) {
    super(message)
    this.name = 'RateLimitError'
    const retrySec = clampRetrySeconds(options?.retryAfterSeconds ?? 30)
    this.retryAfterSeconds = retrySec
    this.resetAtMs = options?.resetAtMs ?? Date.now() + retrySec * 1000
    this.policyId = options?.policyId
    this.limit = options?.limit
  }
}

function clampRetrySeconds(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1
  return Math.min(3600, Math.max(1, Math.ceil(value)))
}

function parseOptionalInt(raw: string | null): number | undefined {
  if (!raw) return undefined
  const num = Number(raw.trim())
  if (!Number.isFinite(num) || num < 0) return undefined
  return Math.floor(num)
}

/**
 * Parse standard IETF `RateLimit-*`, legacy `X-RateLimit-*`, and `Retry-After` headers.
 */
export function parseRateLimitHeaders(
  headers: Headers,
  nowMs: number = Date.now(),
): {
  limit?: number
  remaining?: number
  resetAtMs?: number
  retryAfterSeconds?: number
} {
  const limit =
    parseOptionalInt(headers.get('RateLimit-Limit')) ??
    parseOptionalInt(headers.get('X-RateLimit-Limit'))

  const remaining =
    parseOptionalInt(headers.get('RateLimit-Remaining')) ??
    parseOptionalInt(headers.get('X-RateLimit-Remaining'))

  const rawReset =
    parseOptionalInt(headers.get('RateLimit-Reset')) ??
    parseOptionalInt(headers.get('X-RateLimit-Reset'))

  let resetAtMs: number | undefined
  if (rawReset !== undefined) {
    // Values > 1e9 represent Unix epoch seconds; smaller values represent delta seconds
    resetAtMs = rawReset > 1_000_000_000 ? rawReset * 1000 : nowMs + rawReset * 1000
  }

  let retryAfterSeconds: number | undefined
  const rawRetryAfter = headers.get('Retry-After')?.trim()
  if (rawRetryAfter) {
    const numeric = Number(rawRetryAfter)
    if (Number.isFinite(numeric)) {
      retryAfterSeconds = clampRetrySeconds(numeric)
    } else {
      const parsedDateMs = Date.parse(rawRetryAfter)
      if (Number.isFinite(parsedDateMs)) {
        retryAfterSeconds = clampRetrySeconds((parsedDateMs - nowMs) / 1000)
      }
    }
  }

  return {
    limit,
    remaining,
    resetAtMs,
    retryAfterSeconds,
  }
}

/**
 * Detect whether an unknown error or response object represents a rate-limit violation.
 */
export function isRateLimitError(error: unknown): boolean {
  if (!error) return false
  if (error instanceof RateLimitError) return true

  if (typeof error === 'object') {
    const record = error as Record<string, unknown>
    if (
      record.status === 429 ||
      record.code === 'RATE_LIMITED' ||
      record.rateLimited === true
    ) {
      return true
    }
  }

  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : typeof error === 'string'
        ? error.toLowerCase()
        : ''

  if (!msg) return false
  return (
    msg.includes('429') ||
    msg.includes('rate_limited') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests')
  )
}

/**
 * Extract retry-after duration in seconds from a RateLimitError, response payload, or error message.
 */
export function extractRetryAfterSeconds(
  error: unknown,
  fallbackSeconds = 30,
): number {
  if (error instanceof RateLimitError) {
    return clampRetrySeconds(error.retryAfterSeconds)
  }

  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>
    if (typeof record.retryAfterSeconds === 'number') {
      return clampRetrySeconds(record.retryAfterSeconds)
    }
  }

  const msg =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : ''

  if (msg) {
    const match = msg.match(/(?:try again|wait|retry)\s+(?:in\s+)?(\d+)\s*(?:s|sec|seconds?)/i)
    if (match?.[1]) {
      return clampRetrySeconds(Number(match[1]))
    }
  }

  return clampRetrySeconds(fallbackSeconds)
}

/**
 * Format a countdown duration in seconds as `0s`, `45s`, or `MM:SS`.
 */
export function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds))
  if (safe < 60) {
    return `${safe}s`
  }
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}
