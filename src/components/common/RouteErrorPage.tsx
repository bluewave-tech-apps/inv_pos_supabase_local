import React from 'react'
import { Link, useNavigate, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { AlertTriangle, ArrowLeft, Home, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import StatusBadge from '@/components/design-system/StatusBadge'

export function RouteErrorPage({ error, reset }: ErrorComponentProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const router = useRouter()

  const errorMessage = error instanceof Error ? error.message : String(error ?? '')

  const handleRetry = () => {
    reset()
    void router.invalidate()
  }

  const handleGoBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back()
    } else {
      void navigate({ to: '/admin' })
    }
  }

  return (
    <div className="flex min-h-[65dvh] flex-col items-center justify-center p-6 text-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="mx-auto max-w-md rounded-[18px] border border-[var(--status-rose-border)] bg-card p-8 space-y-6"
      >
        <div className="flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--status-rose-bg)] text-[var(--status-rose-text)] border border-[var(--status-rose-border)]">
            <AlertTriangle className="h-8 w-8" />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-center gap-2">
            <StatusBadge variant="rose" dot={true}>
              500 ROUTE_ERROR
            </StatusBadge>
            <span className="font-mono text-[11px] text-muted-foreground">
              RENDER_EXCEPTION
            </span>
          </div>
          <h1 className="apple-display text-xl font-semibold text-foreground">
            {t('error.unexpectedTitle', 'Something Went Wrong')}
          </h1>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {t(
              'error.unexpectedDescription',
              'An unexpected error occurred while rendering this page. You can try again or return to the dashboard.',
            )}
          </p>
          {errorMessage && (
            <div className="mt-2 rounded-[11px] border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3 py-2 text-start font-mono text-[11px] text-[var(--status-rose-text)] break-words">
              {errorMessage}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
          <Button
            variant="default"
            size="sm"
            onClick={handleRetry}
            className="w-full sm:w-auto h-8 text-xs"
          >
            <RotateCcw className="me-1.5 h-3.5 w-3.5" />
            {t('error.retry', 'Try Again')}
          </Button>

          <Button
            asChild
            variant="outline"
            size="sm"
            className="w-full sm:w-auto h-8 text-xs"
          >
            <Link to="/admin">
              <Home className="me-1.5 h-3.5 w-3.5" />
              {t('error.returnHome', 'Back to Dashboard')}
            </Link>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleGoBack}
            className="w-full sm:w-auto h-8 text-xs"
          >
            <ArrowLeft className="me-1.5 h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
            {t('error.goBack', 'Go Back')}
          </Button>
        </div>
      </motion.div>
    </div>
  )
}
