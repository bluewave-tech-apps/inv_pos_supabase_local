import React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { FileQuestion, Home, ArrowLeft, Search, LogIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/modules/auth/hooks/useAuth'
import { useUIStore } from '@/stores/ui.store'
import StatusBadge from '@/components/design-system/StatusBadge'

export function NotFoundPage() {
  const { t } = useTranslation(['translation', 'auth'])
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const setCommandSearchOpen = useUIStore((state) => state.setCommandSearchOpen)

  const handleGoBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back()
    } else {
      navigate({ to: isAuthenticated ? '/admin' : '/auth/login' })
    }
  }

  return (
    <div className="flex min-h-[65dvh] flex-col items-center justify-center p-6 text-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="mx-auto max-w-md rounded-[18px] border border-border bg-card p-8 space-y-6"
      >
        <div className="flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-primary-text border border-primary/20">
            <FileQuestion className="h-8 w-8" />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-center gap-2">
            <StatusBadge variant="blue" dot={true}>
              404 NOT_FOUND
            </StatusBadge>
            <span className="font-mono text-[11px] text-muted-foreground">
              ROUTE_UNRESOLVED
            </span>
          </div>
          <h1 className="apple-display text-xl font-semibold text-foreground">
            {t('error.notFoundTitle', 'Page Not Found')}
          </h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {t(
              'error.notFoundDescription',
              'The requested route or resource could not be found or has been relocated within the workspace.',
            )}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
          {isAuthenticated ? (
            <Button
              asChild
              variant="default"
              size="sm"
              className="w-full sm:w-auto h-8 text-xs"
            >
              <Link to="/admin">
                <Home className="me-1.5 h-3.5 w-3.5" />
                {t('error.returnHome', 'Dashboard')}
              </Link>
            </Button>
          ) : (
            <Button
              asChild
              variant="default"
              size="sm"
              className="w-full sm:w-auto h-8 text-xs"
            >
              <Link to="/auth/login">
                <LogIn className="me-1.5 h-3.5 w-3.5 rtl:rotate-180" />
                {t('auth:guard.goToSignIn', 'Go to Sign In')}
              </Link>
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={handleGoBack}
            className="w-full sm:w-auto h-8 text-xs"
          >
            <ArrowLeft className="me-1.5 h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            {t('error.goBack', 'Go Back')}
          </Button>

          {isAuthenticated && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCommandSearchOpen(true)}
              className="w-full sm:w-auto h-8 text-xs"
            >
              <Search className="me-1.5 h-3.5 w-3.5" />
              {t('error.openSearch', 'Search')}
            </Button>
          )}
        </div>
      </motion.div>
    </div>
  )
}
