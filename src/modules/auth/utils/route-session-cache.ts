/**
 * Browser-only Route Session Cache
 *
 * Keeps route guard navigation fast without creating circular dependencies
 * between `useAuth` and `route-guards` or leaking sessions across SSR requests.
 *
 * @module modules/auth/utils/route-session-cache
 */

import type { QueryClient } from '@tanstack/react-query'
import type { CurrentSessionResponse } from '../types/auth.types'

export const ROUTE_SESSION_QUERY_KEY = ['auth', 'route-session'] as const
export const CLIENT_ROUTE_SESSION_TTL_MS = 15_000

let cachedClientSession: CurrentSessionResponse | null = null
let cachedClientSessionExpiresAt = 0
let inFlightClientRouteSession: Promise<CurrentSessionResponse> | null = null

function isBrowserEnvironment(): boolean {
  return typeof window !== 'undefined'
}

/**
 * Returns the cached verified route session in browser environments only.
 * Never returns unauthenticated entries or server-side shared state.
 */
export function getCachedClientRouteSession(): CurrentSessionResponse | null {
  if (!isBrowserEnvironment()) {
    return null
  }
  if (!cachedClientSession || !cachedClientSession.isAuthenticated) {
    return null
  }
  if (Date.now() >= cachedClientSessionExpiresAt) {
    cachedClientSession = null
    cachedClientSessionExpiresAt = 0
    return null
  }
  return cachedClientSession
}

/**
 * Caches a verified authenticated session (`isAuthenticated === true`) on the browser
 * and optionally hydrates the provided QueryClient.
 */
export function primeRouteSessionCache(
  session: CurrentSessionResponse,
  queryClient?: QueryClient,
): void {
  if (!session.isAuthenticated) {
    clearRouteSessionCache(queryClient)
    return
  }

  if (isBrowserEnvironment()) {
    cachedClientSession = session
    cachedClientSessionExpiresAt = Date.now() + CLIENT_ROUTE_SESSION_TTL_MS
  }

  if (queryClient) {
    queryClient.setQueryData(ROUTE_SESSION_QUERY_KEY, session)
  }
}

/**
 * Clears any cached browser route session and optional QueryClient entry.
 */
export function clearRouteSessionCache(queryClient?: QueryClient): void {
  if (isBrowserEnvironment()) {
    cachedClientSession = null
    cachedClientSessionExpiresAt = 0
    inFlightClientRouteSession = null
  }

  if (queryClient) {
    queryClient.removeQueries({ queryKey: ROUTE_SESSION_QUERY_KEY })
  }
}

/**
 * Browser-only in-flight session resolution deduplication.
 */
export function getInFlightClientRouteSession(): Promise<CurrentSessionResponse> | null {
  if (!isBrowserEnvironment()) {
    return null
  }
  return inFlightClientRouteSession
}

/**
 * Sets or clears the browser-only in-flight session promise.
 */
export function setInFlightClientRouteSession(
  promise: Promise<CurrentSessionResponse> | null,
): void {
  if (!isBrowserEnvironment()) {
    return
  }
  inFlightClientRouteSession = promise
}
