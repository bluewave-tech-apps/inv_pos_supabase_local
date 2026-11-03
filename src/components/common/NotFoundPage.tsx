import React from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { FileQuestion, Home, ArrowLeft, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useUIStore } from '@/stores/ui.store'
import AirtableBadge from '@/components/design-system/AirtableBadge'

export function NotFoundPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const setCommandSearchOpen = useUIStore((state) => state.setCommandSearchOpen)

  const handleGoBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back()
    } else {
      navigate({ to: '/admin' })
    }
  }

  return (
    <div className="flex min-h-[65vh] flex-col items-center justify-center p-6 text-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="mx-auto max-w-md rounded-xl border border-slate-200 dark:border-[#222d42] bg-white dark:bg-[#111622] p-8 shadow-xs space-y-6"
      >
        <div className="flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-500 border border-amber-500/20 shadow-xs">
            <FileQuestion className="h-8 w-8" />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-center gap-2">
            <AirtableBadge variant="amber" dot={true}>
              404 NOT_FOUND
            </AirtableBadge>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              ROUTE_UNRESOLVED
            </span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('error.notFoundTitle', 'Page Not Found')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {t(
              'error.notFoundDescription',
              'The requested route or resource could not be found or has been relocated within the workspace.',
            )}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
          <Button
            asChild
            variant="default"
            size="sm"
            className="w-full sm:w-auto h-8 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-slate-950"
          >
            <Link to="/admin">
              <Home className="mr-1.5 h-3.5 w-3.5" />
              {t('error.returnHome', 'Dashboard')}
            </Link>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleGoBack}
            className="w-full sm:w-auto h-8 text-xs border-slate-200 dark:border-[#222d42] bg-slate-50 dark:bg-[#0b0e14] text-slate-700 dark:text-slate-300"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            {t('error.goBack', 'Go Back')}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCommandSearchOpen(true)}
            className="w-full sm:w-auto h-8 text-xs text-slate-600 dark:text-slate-300 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-[#1a2334]"
          >
            <Search className="mr-1.5 h-3.5 w-3.5" />
            {t('error.openSearch', 'Search')}
          </Button>
        </div>
      </motion.div>
    </div>
  )
}
