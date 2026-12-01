import { createRouter } from '@tanstack/react-router'
import { QueryClient } from '@tanstack/react-query'
import { isBrowserOffline } from '@/lib/pwa/connectivity'
import { routeTree } from './routeTree.gen'
import { NotFoundPage } from './components/common/NotFoundPage'
import { RouteErrorPage } from './components/common/RouteErrorPage'

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5, // 5 minutes
        gcTime: 1000 * 60 * 60 * 24, // 24 hours for IndexedDB persistence
        networkMode: 'offlineFirst',
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          if (isBrowserOffline()) return false
          const msg = error instanceof Error ? error.message.toLowerCase() : ''
          if (msg.includes('401') || msg.includes('403') || msg.includes('404')) {
            return false
          }
          return failureCount < 2
        },
      },
      mutations: {
        networkMode: 'offlineFirst',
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
