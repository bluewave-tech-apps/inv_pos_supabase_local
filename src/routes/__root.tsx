import React, { useEffect, useMemo } from 'react'
import {
  createRootRouteWithContext,
  HeadContent,
  Scripts,
} from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { AppLayout } from '@/components/layout/AppLayout'
import { NotFoundPage } from '@/components/common/NotFoundPage'
import { PwaRuntimeProvider } from '@/components/pwa/PwaRuntimeProvider'
import {
  createIdbQueryPersister,
  QUERY_CACHE_BUSTER,
  QUERY_CACHE_MAX_AGE_MS,
  shouldPersistQueryKey,
} from '@/lib/pwa/query-persister'
import {
  getServerPublicRuntimeConfig,
  readBrowserRuntimeConfig,
  serializeRuntimeConfig,
} from '@/lib/runtime-config'
import { useUIStore } from '@/stores/ui.store'
import { useLanguage } from '@/lib/i18n/useLanguage'
import '@/lib/i18n'
import '@/styles/globals.css'

const getPublicRuntimeConfig = createServerFn({ method: 'GET' }).handler(
  async () => getServerPublicRuntimeConfig(),
)

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
}>()({
  loader: async () => await getPublicRuntimeConfig(),
  staleTime: Infinity,
  shouldReload: false,
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      {
        title: 'Inventory & POS Operations Platform',
      },
      {
        name: 'description',
        content:
          'Real-time inventory management and POS system with ClickHouse/Airtable design system and local Supabase.',
      },
      { name: 'theme-color', content: '#0b0e14' },
      { name: 'mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
      { name: 'apple-mobile-web-app-title', content: 'InvPOS' },
    ],
    links: [
      {
        rel: 'manifest',
        href: '/manifest.webmanifest',
      },
      {
        rel: 'apple-touch-icon',
        href: '/icons/apple-touch-icon.png',
      },
      {
        rel: 'icon',
        type: 'image/svg+xml',
        href: '/icons/icon.svg',
      },
      {
        rel: 'preconnect',
        href: 'https://fonts.googleapis.com',
      },
    ],
  }),
  component: RootComponent,
  notFoundComponent: NotFoundPage,
})

function RootComponent() {
  const { queryClient } = Route.useRouteContext()
  const loaderConfig = Route.useLoaderData()
  const runtimeConfig = loaderConfig ??
    readBrowserRuntimeConfig() ?? {
      supabaseUrl: '',
      supabaseKey: '',
    }
  const initializeTheme = useUIStore((state) => state.initializeTheme)
  const resolvedTheme = useUIStore((state) => state.resolvedTheme)
  const { language, isRtl } = useLanguage()
  const isBrowser = typeof window !== 'undefined'

  const persister = useMemo(
    () => (isBrowser ? createIdbQueryPersister() : null),
    [isBrowser]
  )

  useEffect(() => {
    initializeTheme()
  }, [initializeTheme])

  const appTree = (
    <html
      lang={language}
      dir={isRtl ? 'rtl' : 'ltr'}
      className={resolvedTheme === 'dark' ? 'dark' : ''}
      data-theme={resolvedTheme}
    >
      <head>
        <HeadContent />
        <script
          id="__app_config__"
          dangerouslySetInnerHTML={{
            __html: `window.__APP_CONFIG__=${serializeRuntimeConfig(runtimeConfig)};`,
          }}
        />
      </head>
      <body className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0b0e14] dark:text-slate-100 font-sans antialiased selection:bg-amber-400 selection:text-slate-950 transition-colors duration-200">
        <PwaRuntimeProvider>
          <AppLayout />
        </PwaRuntimeProvider>
        <Scripts />
      </body>
    </html>
  )

  if (persister) {
    return (
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{
          persister,
          maxAge: QUERY_CACHE_MAX_AGE_MS,
          buster: QUERY_CACHE_BUSTER,
          dehydrateOptions: {
            shouldDehydrateQuery: (query) =>
              query.state.status === 'success' && shouldPersistQueryKey(query.queryKey),
          },
        }}
      >
        {appTree}
      </PersistQueryClientProvider>
    )
  }

  return <QueryClientProvider client={queryClient}>{appTree}</QueryClientProvider>
}
