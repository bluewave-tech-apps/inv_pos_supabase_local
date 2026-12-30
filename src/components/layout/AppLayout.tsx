import { Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { getYear } from 'date-fns'
import { motion } from 'framer-motion'
import { Loader2, LogIn, ShieldAlert } from 'lucide-react'
import React, { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RateLimitBanner } from '@/components/common/RateLimitBanner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { FirstLoginPasswordDialog } from '@/modules/employees/components/FirstLoginPasswordDialog'
import {
  buildSafeRedirectTarget,
  isMinimalChromeRoute,
  isPublicAuthRoute,
} from '@/modules/rbac/utils/route-guards'
import { TenantSubscriptionBanner } from '@/modules/tenant-context/components/TenantSubscriptionBanner'
import { useUIStore } from '@/stores/ui.store'
import { AppNavbar } from './AppNavbar'
import { AppSidebar } from './AppSidebar'
import { AuthMinimalBar } from './AuthMinimalBar'
import { CommandSearchDialog } from './CommandSearchDialog'

interface AppLayoutProps {
  initialAuthenticated?: boolean
}

export function AppLayout({ initialAuthenticated = false }: AppLayoutProps = {}) {
  const year = getYear(new Date())
  const { t } = useTranslation(['auth', 'translation'])
  const navigate = useNavigate()
  const location = useRouterState({ select: (state) => state.location })
  const { isAuthenticated, isLoading, isHydrated } = useAuth()
  const [hasMounted, setHasMounted] = useState(false)

  useEffect(() => {
    setHasMounted(true)
  }, [])

  const pathname = location.pathname || '/'
  const isPublicAuth = isPublicAuthRoute(pathname)
  const isMinimalChrome = isMinimalChromeRoute(pathname)
  const hasSettledUnauthenticated = hasMounted && isHydrated && !isLoading && !isAuthenticated
  const effectiveAuthenticated = hasSettledUnauthenticated
    ? false
    : Boolean(isAuthenticated || (initialAuthenticated && (!hasMounted || isLoading)))

  const showAppChrome = effectiveAuthenticated && !isMinimalChrome
  const shouldBlurAndLock = !isPublicAuth && !effectiveAuthenticated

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

  useEffect(() => {
    if (!showAppChrome) {
      setCommandSearchOpen(false)
      setMobileSidebarOpen(false)
    }
  }, [showAppChrome, setCommandSearchOpen, setMobileSidebarOpen])

  useEffect(() => {
    if (!isPublicAuth && hasSettledUnauthenticated) {
      const redirectTarget = buildSafeRedirectTarget(pathname, location.searchStr)
      void navigate({
        to: '/auth/login',
        search: { redirect: redirectTarget },
        replace: true,
      })
    }
  }, [isPublicAuth, hasSettledUnauthenticated, pathname, location.searchStr, navigate])

  const redirectTarget = buildSafeRedirectTarget(pathname, location.searchStr)

  return (
    <div className="flex min-h-screen min-h-dvh w-full bg-background text-foreground font-sans antialiased transition-colors duration-200 print:block print:min-h-0 print:bg-white print:text-slate-950">
      <a href="#main-content" className="skip-link print:hidden">
        {t('translation:common.a11y.skipToContent', 'Skip to main content')}
      </a>

      {/* Collapsible Sidebar - Only displayed when user is authenticated on app routes */}
      {showAppChrome && (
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
        {/* Top Navigation: full AppNavbar only when authenticated on app routes; minimal Language/Theme bar on auth & tenant status routes */}
        {showAppChrome ? (
          <div className="print:hidden">
            <AppNavbar
              isSidebarCollapsed={isSidebarCollapsed}
              isMobileSidebarOpen={isMobileSidebarOpen}
              onToggleSidebarCollapse={toggleSidebarCollapse}
              onToggleMobileSidebar={toggleMobileSidebar}
              onOpenCommandSearch={() => setCommandSearchOpen(true)}
            />
          </div>
        ) : isMinimalChrome ? (
          <AuthMinimalBar />
        ) : null}

        {/* Global Command Palette Search Dialog - Only mounted when authenticated on app routes */}
        {showAppChrome && (
          <div className="print:hidden">
            <CommandSearchDialog open={isCommandSearchOpen} onOpenChange={setCommandSearchOpen} />
          </div>
        )}

        {/* Mandatory First-Login Password Change Guard */}
        {showAppChrome && (
          <div className="print:hidden">
            <FirstLoginPasswordDialog />
          </div>
        )}

        {/* Global Rate-Limit Countdown Banner */}
        <RateLimitBanner />

        {/* Tenant Subscription Warning & Platform Support Session Banner */}
        {showAppChrome && <TenantSubscriptionBanner />}

        {/* Main Routed Page Content with Framer Motion transitions + Blur-and-Lock Safety Net */}
        <main
          id="main-content"
          tabIndex={-1}
          className="relative flex-1 overflow-x-hidden focus:outline-none print:overflow-visible"
        >
          <div
            aria-hidden={shouldBlurAndLock ? true : undefined}
            inert={shouldBlurAndLock ? true : undefined}
            className={cn(
              'transition-all duration-150',
              shouldBlurAndLock && 'pointer-events-none select-none blur-md opacity-40',
            )}
          >
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14, ease: 'easeOut' }}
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
          </div>

          {shouldBlurAndLock && (
            <div
              role="status"
              aria-live="polite"
              className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-md p-4 print:hidden"
            >
              <div className="w-full max-w-sm rounded-[18px] border border-border bg-card/95 p-6 text-center space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-primary/25 bg-accent text-primary-text">
                  <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="apple-display text-base font-semibold text-foreground">
                    {t('auth:guard.lockedTitle', 'Authentication Required')}
                  </h2>
                  <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                    <Loader2
                      className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none text-primary-text"
                      aria-hidden="true"
                    />
                    <span>
                      {isLoading || !isHydrated
                        ? t('auth:guard.verifyingSession', 'Verifying your active session...')
                        : t(
                            'auth:guard.redirectingToLogin',
                            'Session required. Redirecting to sign in...',
                          )}
                    </span>
                  </p>
                </div>
                <Button
                  size="sm"
                  className="w-full gap-1.5"
                  onClick={() =>
                    void navigate({
                      to: '/auth/login',
                      search: { redirect: redirectTarget },
                      replace: true,
                    })
                  }
                >
                  <LogIn className="h-3.5 w-3.5 rtl:rotate-180" />
                  <span>{t('auth:guard.goToSignIn', 'Go to Sign In')}</span>
                </Button>
              </div>
            </div>
          )}
        </main>

        {/* Footer */}
        <footer className="border-t border-border bg-sidebar py-3 text-center text-xs text-muted-foreground transition-colors print:hidden">
          <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-2 px-4 sm:px-6">
            <div>Bluewave Tech Apps &bull;</div>
            <div className="font-mono text-[11px] text-muted-foreground">
              All rights reserved {year}
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}
