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
      className="fixed bottom-4 end-4 z-50 flex max-w-sm items-center gap-3 rounded-[18px] border border-border bg-popover/95 backdrop-blur-xl px-4 py-3 text-popover-foreground"
    >
      <RefreshCw className={`h-4 w-4 shrink-0 text-primary-text ${isUpdating ? 'animate-spin' : ''}`} />
      <div className="min-w-0 flex-1 text-xs">
        <div className="font-semibold text-popover-foreground">
          {t('update.title', 'New version available')}
        </div>
        <div className="text-muted-foreground">
          {t('update.description', 'Reload when ready to apply the latest updates.')}
        </div>
      </div>
      <Button
        size="sm"
        className="h-7 shrink-0 text-xs"
        disabled={isUpdating}
        onClick={applyPendingSwUpdate}
      >
        {isUpdating ? t('update.updating', 'Updating...') : t('update.action', 'Update now')}
      </Button>
      <button
        type="button"
        aria-label={t('update.dismiss', 'Dismiss')}
        onClick={() => setHasUpdate(false)}
        className="rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
