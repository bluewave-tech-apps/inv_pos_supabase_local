import React from 'react'
import { Link, useNavigate, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { AlertTriangle, ArrowLeft, Home, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import AirtableBadge from '@/components/design-system/AirtableBadge'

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
    <div className="flex min-h-[65vh] flex-col items-center justify-center p-6 text-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="mx-auto max-w-md rounded-xl border border-rose-200 dark:border-rose-900/50 bg-white dark:bg-[#111622] p-8 shadow-xs space-y-6"
      >
        <div className="flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-500 border border-rose-500/20 shadow-xs">
            <AlertTriangle className="h-8 w-8" />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-center gap-2">
            <AirtableBadge variant="rose" dot={true}>
              500 ROUTE_ERROR
            </AirtableBadge>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              RENDER_EXCEPTION
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('error.unexpectedTitle', 'Something Went Wrong')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {t(
              'error.unexpectedDescription',
              'An unexpected error occurred while rendering this page. You can try again or return to the dashboard.',
            )}
          </p>
          {errorMessage && (
            <div className="mt-2 rounded-md border border-rose-200 dark:border-rose-900/40 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-2 text-left font-mono text-[11px] text-rose-700 dark:text-rose-300 break-words">
              {errorMessage}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
          <Button
            variant="default"
            size="sm"
            onClick={handleRetry}
            className="w-full sm:w-auto h-8 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-slate-950"
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            {t('error.retry', 'Try Again')}
          </Button>

          <Button
            asChild
            variant="outline"
            size="sm"
            className="w-full sm:w-auto h-8 text-xs border-slate-200 dark:border-[#222d42] bg-slate-50 dark:bg-[#0b0e14] text-slate-700 dark:text-slate-300"
          >
            <Link to="/admin">
              <Home className="mr-1.5 h-3.5 w-3.5" />
              {t('error.returnHome', 'Back to Dashboard')}
            </Link>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleGoBack}
            className="w-full sm:w-auto h-8 text-xs text-slate-600 dark:text-slate-300 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-[#1a2334]"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            {t('error.goBack', 'Go Back')}
          </Button>
        </div>
      </motion.div>
    </div>
  )
}
