import React, { useEffect, useMemo } from 'react'
import {
  createRootRouteWithContext,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { QueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { MotionConfig } from 'framer-motion'
import { Toaster } from 'sonner'
import { AppLayout } from '@/components/layout/AppLayout'
import { NotFoundPage } from '@/components/common/NotFoundPage'
import { RouteErrorPage } from '@/components/common/RouteErrorPage'
import { PwaRuntimeProvider } from '@/components/pwa/PwaRuntimeProvider'
import { enforceRootRouteGuard } from '@/modules/rbac/utils/route-guards'
import { TenantContextProvider } from '@/modules/tenant-context/components/TenantContextProvider'
import {
  createIdbQueryPersister,
  QUERY_CACHE_BUSTER,
  QUERY_CACHE_MAX_AGE_MS,
  shouldPersistQueryKey,
} from '@/lib/pwa/query-persister'
import {
  getServerPublicRuntimeConfig,
  readBrowserRuntimeConfig,
  RUNTIME_CONFIG_ELEMENT_ID,
  serializeRuntimeConfig,
} from '@/lib/runtime-config'
import { useUIStore } from '@/stores/ui.store'
import { useLanguage } from '@/lib/i18n/useLanguage'
import '@/lib/i18n'
import '@/styles/globals.css'

const getPublicRuntimeConfig = createServerFn({ method: 'GET' }).handler(
  async () => getServerPublicRuntimeConfig(),
)

const THEME_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem('app_ui_shell_v1');var theme='system';var density='comfortable';if(raw){var parsed=JSON.parse(raw);if(parsed&&parsed.state){if(parsed.state.theme){theme=parsed.state.theme;}if(parsed.state.layoutDensity==='compact'){density='compact';}}}var prefersDark=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches;var resolved=theme==='system'?(prefersDark?'dark':'light'):theme;var root=document.documentElement;if(resolved==='dark'){root.classList.add('dark');root.setAttribute('data-theme','dark');root.style.colorScheme='dark';}else{root.classList.remove('dark');root.setAttribute('data-theme','light');root.style.colorScheme='light';}root.setAttribute('data-density',density);var meta=document.querySelector('meta[name="theme-color"]');if(meta){meta.setAttribute('content',resolved==='dark'?'#000000':'#f5f5f7');}}catch(e){}})();`

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
}>()({
  beforeLoad: async ({ location, context }) =>
    enforceRootRouteGuard({
      pathname: location.pathname,
      searchStr: location.searchStr,
      queryClient: context.queryClient,
    }),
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
          'Real-time inventory management and POS operations platform powered by local Supabase.',
      },
      { name: 'theme-color', content: '#f5f5f7' },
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
        rel: 'icon',
        href: '/favicon.ico',
        sizes: 'any',
      },
      {
        rel: 'icon',
        type: 'image/svg+xml',
        href: '/icons/icon.svg',
      },
      {
        rel: 'apple-touch-icon',
        href: '/icons/apple-touch-icon.png',
      },
    ],
  }),
  component: RootComponent,
  errorComponent: RootErrorComponent,
  notFoundComponent: NotFoundPage,
})

function RootErrorComponent(props: ErrorComponentProps) {
  const { language, isRtl } = useLanguage()
  return (
    <html lang={language} dir={isRtl ? 'rtl' : 'ltr'} suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen min-h-dvh bg-background text-foreground font-sans antialiased">
        <main id="main-content">
          <RouteErrorPage {...props} />
        </main>
        <Scripts />
      </body>
    </html>
  )
}

function RootComponent() {
  const { queryClient, authSession } = Route.useRouteContext()
  const loaderConfig = Route.useLoaderData()
  const runtimeConfig = loaderConfig ??
    readBrowserRuntimeConfig() ?? {
      supabaseUrl: '',
      supabaseKey: '',
    }
  const initializeTheme = useUIStore((state) => state.initializeTheme)
  const resolvedTheme = useUIStore((state) => state.resolvedTheme)
  const layoutDensity = useUIStore((state) => state.layoutDensity)
  const { language, isRtl } = useLanguage()

  const persister = useMemo(() => createIdbQueryPersister(), [])

  useEffect(() => {
    initializeTheme()
  }, [initializeTheme])

  const appTree = (
    <html
      lang={language}
      dir={isRtl ? 'rtl' : 'ltr'}
      className={resolvedTheme === 'dark' ? 'dark' : ''}
      data-theme={resolvedTheme}
      data-density={layoutDensity}
      suppressHydrationWarning
    >
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script
          id={RUNTIME_CONFIG_ELEMENT_ID}
          type="application/json"
          dangerouslySetInnerHTML={{
            __html: serializeRuntimeConfig(runtimeConfig),
          }}
        />
      </head>
      <body className="min-h-screen min-h-dvh bg-background text-foreground font-sans antialiased transition-colors duration-200">
        <MotionConfig reducedMotion="user">
          <PwaRuntimeProvider>
            <TenantContextProvider>
              <AppLayout initialAuthenticated={Boolean(authSession?.isAuthenticated)} />
            </TenantContextProvider>
          </PwaRuntimeProvider>
        </MotionConfig>
        <Toaster
          theme={resolvedTheme}
          position={isRtl ? 'bottom-left' : 'bottom-right'}
          richColors
          toastOptions={{
            className:
              'rounded-[14px] border border-border bg-popover text-popover-foreground font-sans shadow-none',
          }}
        />
        <Scripts />
      </body>
    </html>
  )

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
