import { createRouter } from '@tanstack/react-router'
import { QueryClient } from '@tanstack/react-query'
import { isBrowserOffline } from '@/lib/pwa/connectivity'
import {
  extractRetryAfterSeconds,
  isRateLimitError,
} from '@/lib/rate-limit/types'
import { routeTree } from './routeTree.gen'
import { NotFoundPage } from './components/common/NotFoundPage'
import { RouteErrorPage } from './components/common/RouteErrorPage'

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (isBrowserOffline()) return false

  if (isRateLimitError(error)) {
    const retryAfter = extractRetryAfterSeconds(error, 30)
    // Stop retry storms for >10s lockouts; allow at most 1 retry for brief limits
    if (retryAfter > 10 || failureCount >= 1) {
      return false
    }
    return true
  }

  const msg = error instanceof Error ? error.message.toLowerCase() : ''
  if (msg.includes('401') || msg.includes('403') || msg.includes('404')) {
    return false
  }
  return failureCount < 2
}

export function computeQueryRetryDelay(
  attemptIndex: number,
  error: unknown,
): number {
  if (isRateLimitError(error)) {
    const retryAfter = extractRetryAfterSeconds(error, 5)
    return Math.min(retryAfter, 10) * 1000 + 350
  }
  return Math.min(1000 * 2 ** attemptIndex, 30_000)
}

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5, // 5 minutes
        gcTime: 1000 * 60 * 60 * 24, // 24 hours for IndexedDB persistence
        networkMode: 'offlineFirst',
        refetchOnWindowFocus: false,
        retry: shouldRetryQuery,
        retryDelay: computeQueryRetryDelay,
      },
      mutations: {
        networkMode: 'offlineFirst',
        retry: (_failureCount, error) => !isRateLimitError(error) && false,
      },
    },
  })

  const router = createRouter({
    routeTree,
    context: {
      queryClient,
    },
    defaultPreload: 'intent',
    scrollRestoration: true,
    defaultNotFoundComponent: NotFoundPage,
    defaultErrorComponent: RouteErrorPage,
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
