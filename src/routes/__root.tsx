import React, { useEffect } from 'react'
import {
  createRootRouteWithContext,
  HeadContent,
  Scripts,
} from '@tanstack/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AppLayout } from '@/components/layout/AppLayout'
import { useTheme } from '@/lib/theme/useTheme'
import { useLanguage } from '@/lib/i18n/useLanguage'
import '@/lib/i18n'
import '@/styles/globals.css'

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
}>()({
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
    ],
    links: [
      {
        rel: 'preconnect',
        href: 'https://fonts.googleapis.com',
      },
    ],
  }),
  component: RootComponent,
})

function RootComponent() {
  const { queryClient } = Route.useRouteContext()
  const { initializeTheme } = useTheme()
  const { language, isRtl } = useLanguage()

  useEffect(() => {
    initializeTheme()
  }, [initializeTheme])

  return (
    <QueryClientProvider client={queryClient}>
      <html lang={language} dir={isRtl ? 'rtl' : 'ltr'} className="dark">
        <head>
          <HeadContent />
        </head>
        <body className="min-h-screen bg-[#0b0e14] text-slate-100 font-sans antialiased selection:bg-amber-400 selection:text-slate-950">
          <AppLayout />
          <Scripts />
        </body>
      </html>
    </QueryClientProvider>
  )
}
