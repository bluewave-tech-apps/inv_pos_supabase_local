/**
 * Safe Prompt-to-Update Toast
 * Appears when a new Service Worker is waiting, without interrupting active checkouts.
 */

import React from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { applyPendingSwUpdate, useSwUpdateStore } from '@/lib/pwa/register-sw'

export function PwaUpdateToast() {
  const { t } = useTranslation('pwa')
  const hasUpdate = useSwUpdateStore((s) => s.hasUpdate)
  const isUpdating = useSwUpdateStore((s) => s.isUpdating)
  const setHasUpdate = useSwUpdateStore((s) => s.setHasUpdate)

  if (!hasUpdate) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-3 rounded-xl border border-amber-500/40 bg-slate-900 px-4 py-3 text-slate-100 shadow-2xl"
    >
      <RefreshCw className={`h-4 w-4 shrink-0 text-amber-400 ${isUpdating ? 'animate-spin' : ''}`} />
      <div className="min-w-0 flex-1 text-xs">
        <div className="font-semibold text-white">
          {t('update.title', 'New version available')}
        </div>
        <div className="text-slate-300">
          {t('update.description', 'Reload when ready to apply the latest updates.')}
        </div>
      </div>
      <Button
        size="sm"
        className="h-7 shrink-0 bg-amber-400 text-xs font-semibold text-slate-950 hover:bg-amber-300"
        disabled={isUpdating}
        onClick={applyPendingSwUpdate}
      >
        {isUpdating ? t('update.updating', 'Updating...') : t('update.action', 'Update now')}
      </Button>
      <button
        type="button"
        aria-label={t('update.dismiss', 'Dismiss')}
        onClick={() => setHasUpdate(false)}
        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
