/**
 * Frontend Global Fetch Interceptor & Rate-Limit-Aware Fetch Wrapper
 *
 * Intercepts same-origin `/api/*` and `/_serverFn*` browser responses to track
 * RateLimit-* headers, capture HTTP 429 cooldowns into Zustand, and emit
 * deduplicated localized Sonner warning toasts.
 *
 * @module lib/rate-limit/client-interceptor
 */

import { toast } from 'sonner'
import i18n from '@/lib/i18n'
import { useRateLimitStore } from '@/stores/rate-limit.store'
import {
  parseRateLimitHeaders,
  RateLimitError,
  type RateLimitErrorPayload,
  type RateLimitPolicyId,
} from './types'

const TOAST_DEDUP_WINDOW_MS = 5_000
const RATE_LIMIT_TOAST_ID = 'invpos-rate-limit-warning'

let originalFetch: typeof window.fetch | null = null
let isInstalled = false
let lastToastAtMs = 0

function resolveRequestUrl(input: RequestInfo | URL): URL | null {
  if (typeof window === 'undefined') return null
  try {
    const raw =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url
    return new URL(raw, window.location.origin)
  } catch {
    return null
  }
}

export function isInterceptableApiUrl(input: RequestInfo | URL): {
  match: boolean
  pathname: string
} {
  const url = resolveRequestUrl(input)
  if (!url || typeof window === 'undefined') {
    return { match: false, pathname: '' }
  }
  if (url.origin !== window.location.origin) {
    return { match: false, pathname: url.pathname }
  }
  const match =
    url.pathname.startsWith('/api/') || url.pathname.startsWith('/_serverFn')
  return { match, pathname: url.pathname }
}

async function parseRateLimitResponseDetails(response: Response): Promise<{
  retryAfterSeconds: number
  resetAtMs: number
  policyId?: RateLimitPolicyId
  limit?: number
  message: string
}> {
  const headerInfo = parseRateLimitHeaders(response.headers)
  let payload: Partial<RateLimitErrorPayload> | null = null

  try {
    payload = (await response.clone().json()) as Partial<RateLimitErrorPayload>
  } catch {
    // Response might have non-JSON body (e.g., proxy-generated 429)
  }

  const retryAfterSeconds =
    typeof payload?.retryAfterSeconds === 'number' && payload.retryAfterSeconds > 0
      ? Math.ceil(payload.retryAfterSeconds)
      : (headerInfo.retryAfterSeconds ?? 30)

  const parsedResetMs =
    typeof payload?.resetAt === 'string' ? Date.parse(payload.resetAt) : NaN

  const resetAtMs = Number.isFinite(parsedResetMs)
    ? parsedResetMs
    : (headerInfo.resetAtMs ?? Date.now() + retryAfterSeconds * 1000)

  const message =
    typeof payload?.error === 'string' && payload.error.trim()
      ? payload.error
      : i18n.t('rateLimit.toastDescription', {
          seconds: retryAfterSeconds,
          defaultValue: `Too many requests. Please wait ${retryAfterSeconds}s before trying again.`,
        })

  return {
    retryAfterSeconds,
    resetAtMs,
    policyId: payload?.policy,
    limit: typeof payload?.limit === 'number' ? payload.limit : headerInfo.limit,
    message,
  }
}

function emitDeduplicatedRateLimitToast(retryAfterSeconds: number): void {
  const now = Date.now()
  if (now - lastToastAtMs < TOAST_DEDUP_WINDOW_MS) {
    return
  }
  lastToastAtMs = now

  const title = i18n.t('rateLimit.toastTitle', {
    defaultValue: 'Request limit reached',
  })
  const description = i18n.t('rateLimit.toastDescription', {
    seconds: retryAfterSeconds,
    defaultValue: `You are sending requests too quickly. Please wait ${retryAfterSeconds}s.`,
  })

  toast.warning(title, {
    id: RATE_LIMIT_TOAST_ID,
    description,
    duration: 5000,
  })
}

async function handleInterceptedResponse(
  pathname: string,
  response: Response,
  scope?: string,
): Promise<void> {
  const headerInfo = parseRateLimitHeaders(response.headers)

  if (response.status === 429) {
    const details = await parseRateLimitResponseDetails(response)
    useRateLimitStore.getState().recordRateLimitHit({
      policyId: details.policyId,
      endpoint: pathname,
      message: details.message,
      limit: details.limit,
      retryAfterSeconds: details.retryAfterSeconds,
      resetAtMs: details.resetAtMs,
      scope,
    })
    emitDeduplicatedRateLimitToast(details.retryAfterSeconds)
    return
  }

  if (headerInfo.limit !== undefined && headerInfo.remaining !== undefined) {
    useRateLimitStore.getState().recordQuotaHeaders({
      limit: headerInfo.limit,
      remaining: headerInfo.remaining,
      resetAtMs: headerInfo.resetAtMs ?? Date.now() + 60_000,
    })
  }
}

/**
 * Installs an idempotent, SSR-safe global `window.fetch` interceptor for
 * same-origin `/api/*` and `/_serverFn*` traffic.
 */
export function installGlobalRateLimitInterceptor(): void {
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return
  }
  if (isInstalled) {
    return
  }

  originalFetch = window.fetch.bind(window)
  isInstalled = true

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const baseFetch = originalFetch!
    const { match, pathname } = isInterceptableApiUrl(input)
    const response = await baseFetch(input, init)

    if (match) {
      await handleInterceptedResponse(pathname, response)
    }

    return response
  }
}

export function uninstallGlobalRateLimitInterceptor(): void {
  if (typeof window !== 'undefined' && isInstalled && originalFetch) {
    window.fetch = originalFetch
  }
  originalFetch = null
  isInstalled = false
  lastToastAtMs = 0
}

export function resetRateLimitInterceptorState(): void {
  lastToastAtMs = 0
}

export interface RateLimitedFetchOptions {
  maxAutoRetries?: number
  maxAutoRetryAfterSeconds?: number
  scope?: string
}

/**
 * Typed fetch wrapper that throws `RateLimitError` on HTTP 429 and optionally
 * performs a single bounded retry for short `Retry-After` intervals.
 */
export async function rateLimitedFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  options?: RateLimitedFetchOptions,
): Promise<Response> {
  const maxAutoRetries = Math.max(0, options?.maxAutoRetries ?? 0)
  const maxAutoRetryAfterSeconds = options?.maxAutoRetryAfterSeconds ?? 5
  const fetcher =
    typeof window !== 'undefined' && typeof window.fetch === 'function'
      ? window.fetch.bind(window)
      : fetch

  let attempt = 0
  while (true) {
    const response = await fetcher(input, init)
    if (response.status !== 429) {
      return response
    }

    const { pathname } = isInterceptableApiUrl(input)
    const details = await parseRateLimitResponseDetails(response)

    if (!isInstalled) {
      await handleInterceptedResponse(pathname || String(input), response, options?.scope)
    } else if (options?.scope) {
      useRateLimitStore
        .getState()
        .setScopedCooldown(options.scope, details.retryAfterSeconds, details.message)
    }

    if (
      attempt < maxAutoRetries &&
      details.retryAfterSeconds <= maxAutoRetryAfterSeconds &&
      !init?.signal?.aborted
    ) {
      attempt += 1
      await new Promise((resolve) =>
        setTimeout(resolve, details.retryAfterSeconds * 1000 + 250),
      )
      continue
    }

    throw new RateLimitError(details.message, {
      retryAfterSeconds: details.retryAfterSeconds,
      resetAtMs: details.resetAtMs,
      policyId: details.policyId,
      limit: details.limit,
    })
  }
}
