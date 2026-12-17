import { Outlet } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Layers } from 'lucide-react'
import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RateLimitBanner } from '@/components/common/RateLimitBanner'
import { PwaStatusBar } from '@/components/pwa/PwaStatusBar'
import { cn } from '@/lib/utils'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { FirstLoginPasswordDialog } from '@/modules/employees/components/FirstLoginPasswordDialog'
import { TenantSubscriptionBanner } from '@/modules/tenant-context/components/TenantSubscriptionBanner'
import { useUIStore } from '@/stores/ui.store'
import { AppNavbar } from './AppNavbar'
import { AppSidebar } from './AppSidebar'
import { CommandSearchDialog } from './CommandSearchDialog'

const UtcClock = React.memo(function UtcClock() {
  const [utcTime, setUtcTime] = useState<string>('--:--:--')

  useEffect(() => {
    const updateClock = () => {
      setUtcTime(new Date().toISOString().substring(11, 19))
    }
    updateClock()
    const intervalId = window.setInterval(updateClock, 1000)
    return () => window.clearInterval(intervalId)
  }, [])

  return <div className="font-mono text-[10px] text-muted-foreground">UTC {utcTime}</div>
})

export function AppLayout() {
  const { t } = useTranslation()
  const { isAuthenticated } = useAuth()
  const [hasMounted, setHasMounted] = useState(false)

  useEffect(() => {
    setHasMounted(true)
  }, [])

  const showAuthenticatedChrome = hasMounted && isAuthenticated

  const {
    isSidebarCollapsed,
    isMobileSidebarOpen,
    isCommandSearchOpen,
    layoutDensity,
    contentWidth,
    toggleSidebarCollapse,
    setMobileSidebarOpen,
    toggleMobileSidebar,
    setCommandSearchOpen,
  } = useUIStore()

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground font-sans antialiased transition-colors duration-200 print:block print:min-h-0 print:bg-white print:text-slate-950">
      {/* Collapsible Sidebar - Only displayed when user is authenticated */}
      {showAuthenticatedChrome && (
        <div className="print:hidden">
          <AppSidebar
            isCollapsed={isSidebarCollapsed}
            isMobileOpen={isMobileSidebarOpen}
            onToggleCollapse={toggleSidebarCollapse}
            onCloseMobile={() => setMobileSidebarOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 print:block">
        {/* Top Navbar */}
        <div className="print:hidden">
          <AppNavbar
            isSidebarCollapsed={isSidebarCollapsed}
            isMobileSidebarOpen={isMobileSidebarOpen}
            onToggleSidebarCollapse={toggleSidebarCollapse}
            onToggleMobileSidebar={toggleMobileSidebar}
            onOpenCommandSearch={() => setCommandSearchOpen(true)}
          />
        </div>

        {/* Global Command Palette Search Dialog */}
        <div className="print:hidden">
          <CommandSearchDialog open={isCommandSearchOpen} onOpenChange={setCommandSearchOpen} />
        </div>

        {/* Mandatory First-Login Password Change Guard */}
        {showAuthenticatedChrome && (
          <div className="print:hidden">
            <FirstLoginPasswordDialog />
          </div>
        )}

        {/* Telemetry Status Strip */}
        {/* <div className="border-b border-border apple-glass px-4 py-1 text-[11px] text-muted-foreground transition-colors print:hidden">
          <div className="mx-auto flex w-full items-center justify-between">
            <div className="flex items-center gap-3 sm:gap-4 font-mono text-[10px] sm:text-[11px]">
              <PwaStatusBar />
              <span className="hidden md:flex items-center gap-1 text-muted-foreground">
                <Layers className="h-3 w-3 text-[var(--status-purple-text)]" />
                <span>{t("app.eventOutbox")}</span>
              </span>
            </div>
            <UtcClock />
          </div>
        </div> */}

        {/* Global Rate-Limit Countdown Banner */}
        <RateLimitBanner />

        {/* Tenant Subscription Warning & Platform Support Session Banner */}
        {showAuthenticatedChrome && <TenantSubscriptionBanner />}

        {/* Main Routed Page Content with Framer Motion transitions */}
        <main className="flex-1 overflow-x-hidden print:overflow-visible">
          <AnimatePresence mode="wait">
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className={cn(
                'w-full transition-all duration-200 print:max-w-none print:p-0 print:m-0 print:transform-none',
                contentWidth === 'full'
                  ? 'max-w-none w-full px-3 sm:px-6'
                  : 'mx-auto max-w-7xl px-4 sm:px-6',
                layoutDensity === 'compact' ? 'py-3 sm:py-4' : 'py-6',
              )}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Footer */}
        <footer className="border-t border-border bg-sidebar py-3 text-center text-xs text-muted-foreground transition-colors print:hidden">
          <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-2 px-4 sm:px-6">
            <div>Bluewave Tech Apps &bull;</div>
            <div className="font-mono text-[11px] text-muted-foreground">All rights reserved</div>
          </div>
        </footer>
      </div>
    </div>
  )
}
