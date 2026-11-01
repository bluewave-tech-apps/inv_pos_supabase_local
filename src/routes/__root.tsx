import React from 'react'
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  HeadContent,
  Scripts,
} from '@tanstack/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Boxes,
  Store,
  CalendarDays,
  ShieldCheck,
  Settings,
  Activity,
  Layers,
  Database,
  Radio,
} from 'lucide-react'
import AirtableBadge from '@/components/design-system/AirtableBadge'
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

  return (
    <QueryClientProvider client={queryClient}>
      <html lang="en" className="dark">
        <head>
          <HeadContent />
        </head>
        <body className="min-h-screen bg-[#0b0e14] text-slate-100 font-sans antialiased selection:bg-amber-400 selection:text-slate-950">
          <div className="flex min-h-screen flex-col">
            {/* Top Telemetry Header - ClickHouse Amber & Dark Aesthetic */}
            <header className="sticky top-0 z-50 border-b border-[#222d42] bg-[#0f1420]/95 backdrop-blur-sm">
              <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
                <div className="flex items-center gap-6">
                  <Link
                    to="/"
                    className="flex items-center gap-2 font-bold tracking-tight text-white hover:opacity-90"
                  >
                    <div className="flex h-7 w-7 items-center justify-center rounded bg-amber-400 text-slate-950 font-mono text-sm font-black shadow-sm">
                      CK
                    </div>
                    <div className="flex flex-col">
                      <span className="text-sm font-semibold tracking-wide">
                        INV &bull; POS
                      </span>
                      <span className="font-mono text-[9px] uppercase tracking-widest text-amber-400">
                        EDA ARCHITECTURE
                      </span>
                    </div>
                  </Link>

                  {/* Module Navigation Tabs */}
                  <nav className="hidden md:flex items-center gap-1 text-xs">
                    <Link
                      to="/"
                      className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-slate-300 transition-colors hover:bg-[#1a2334] hover:text-white [&.active]:bg-[#1e283d] [&.active]:text-amber-400 font-medium"
                    >
                      <Activity className="h-3.5 w-3.5" />
                      Dashboard
                    </Link>
                    <Link
                      to="/inventory"
                      className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-slate-300 transition-colors hover:bg-[#1a2334] hover:text-white [&.active]:bg-[#1e283d] [&.active]:text-amber-400 font-medium"
                    >
                      <Boxes className="h-3.5 w-3.5" />
                      Inventory
                    </Link>
                    <Link
                      to="/restaurant/pos"
                      className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-slate-300 transition-colors hover:bg-[#1a2334] hover:text-white [&.active]:bg-[#1e283d] [&.active]:text-amber-400 font-medium"
                    >
                      <Store className="h-3.5 w-3.5" />
                      Restaurant POS
                    </Link>
                    <Link
                      to="/events"
                      className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-slate-300 transition-colors hover:bg-[#1a2334] hover:text-white [&.active]:bg-[#1e283d] [&.active]:text-amber-400 font-medium"
                    >
                      <CalendarDays className="h-3.5 w-3.5" />
                      Calendar
                    </Link>
                    <Link
                      to="/rbac/roles"
                      className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-slate-300 transition-colors hover:bg-[#1a2334] hover:text-white [&.active]:bg-[#1e283d] [&.active]:text-amber-400 font-medium"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      RBAC
                    </Link>
                    <Link
                      to="/admin"
                      className="flex items-center gap-1.5 rounded px-2.5 py-1.5 text-slate-300 transition-colors hover:bg-[#1a2334] hover:text-white [&.active]:bg-[#1e283d] [&.active]:text-amber-400 font-medium"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Admin
                    </Link>
                  </nav>
                </div>

                {/* Status Badges & Auth */}
                <div className="flex items-center gap-3">
                  <div className="hidden sm:flex items-center gap-2">
                    <AirtableBadge variant="emerald" dot={true}>
                      Supabase :8001
                    </AirtableBadge>
                    <AirtableBadge variant="teal" dot={true}>
                      PgBouncer :6543
                    </AirtableBadge>
                  </div>

                  <Link
                    to="/auth/login"
                    className="rounded border border-[#222d42] bg-[#161d2c] px-3 py-1 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-400/50 hover:text-amber-400"
                  >
                    Sign In
                  </Link>
                </div>
              </div>

              {/* Sub-Header / Telemetry Status Bar */}
              <div className="border-t border-[#1e2638] bg-[#0b0e14]/90 px-4 py-1 text-[11px] text-slate-400">
                <div className="mx-auto flex max-w-7xl items-center justify-between">
                  <div className="flex items-center gap-4 font-mono">
                    <span className="flex items-center gap-1 text-amber-400/90">
                      <Radio className="h-3 w-3 animate-pulse text-emerald-400" />
                      LOCAL RUNTIME ACTIVE
                    </span>
                    <span className="text-slate-500">|</span>
                    <span className="flex items-center gap-1 text-slate-400">
                      <Database className="h-3 w-3 text-sky-400" />
                      PRISMA 7 (pg adapter)
                    </span>
                    <span className="hidden sm:inline-block text-slate-500">|</span>
                    <span className="hidden sm:flex items-center gap-1 text-slate-400">
                      <Layers className="h-3 w-3 text-purple-400" />
                      EVENT OUTBOX READY
                    </span>
                  </div>
                  <div className="font-mono text-slate-500">
                    UTC {new Date().toISOString().substring(11, 19)}
                  </div>
                </div>
              </div>
            </header>

            {/* Main Application Body with Framer Motion page transitions */}
            <main className="flex-1">
              <AnimatePresence mode="wait">
                <motion.div
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  className="mx-auto max-w-7xl px-4 py-6 sm:px-6"
                >
                  <Outlet />
                </motion.div>
              </AnimatePresence>
            </main>

            {/* Footer */}
            <footer className="border-t border-[#222d42] bg-[#0f1420] py-4 text-center text-xs text-slate-500">
              <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
                <div>
                  TanStack Start &bull; Prisma 7 &bull; Local Supabase &bull; FullCalendar
                </div>
                <div className="font-mono text-[11px] text-slate-400">
                  Clean Architecture &plus; Event-Driven Architecture (EDA)
                </div>
              </div>
            </footer>
          </div>
          <Scripts />
        </body>
      </html>
    </QueryClientProvider>
  )
}
