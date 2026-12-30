/**
 * Global Rate-Limit Countdown Banner
 *
 * Displays an Apple-glass amber alert bar below the telemetry strip whenever
 * the frontend receives an HTTP 429 from `/api/*` or `/_serverFn*`, showing a
 * live localized Retry-After countdown and progress bar with RTL support.
 *
 * @module components/common/RateLimitBanner
 */

import React from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ShieldAlert, Timer, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useRateLimitCooldown } from '@/hooks/useRateLimit'
import { useRateLimitStore } from '@/stores/rate-limit.store'

export function RateLimitBanner() {
  const { t } = useTranslation()
  const activeCooldown = useRateLimitStore((state) => state.activeCooldown)
  const bannerDismissedAtMs = useRateLimitStore((state) => state.bannerDismissedAtMs)
  const dismissBanner = useRateLimitStore((state) => state.dismissBanner)

  const {
    isLimited,
    formattedCountdown,
    progressPercent,
    message,
  } = useRateLimitCooldown()

  const isVisible =
    Boolean(isLimited && activeCooldown) &&
    (!bannerDismissedAtMs ||
      (activeCooldown !== null && bannerDismissedAtMs < activeCooldown.startedAtMs))

  return (
    <AnimatePresence>
      {isVisible && activeCooldown && (
        <motion.div
          initial={{ opacity: 0, height: 0, y: -6 }}
          animate={{ opacity: 1, height: 'auto', y: 0 }}
          exit={{ opacity: 0, height: 0, y: -6 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          role="status"
          aria-live="polite"
          className="overflow-hidden border-b border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)] print:hidden"
        >
          <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1 text-xs leading-snug">
                <span className="font-semibold">
                  {t('rateLimit.bannerTitle', 'Request rate limit reached')}
                </span>
                <span className="mx-1.5 opacity-60">&bull;</span>
                <span className="opacity-90">
                  {message ||
                    t(
                      'rateLimit.bannerDescription',
                      'Traffic is temporarily throttled to protect terminal stability.',
                    )}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-amber-border)] bg-background/60 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums">
                <Timer className="h-3 w-3" />
                <span>
                  {t('rateLimit.retryIn', {
                    countdown: formattedCountdown,
                    defaultValue: `Retry in ${formattedCountdown}`,
                  })}
                </span>
              </span>

              <button
                type="button"
                onClick={() => dismissBanner()}
                aria-label={t('rateLimit.dismiss', 'Dismiss rate limit notice')}
                className="flex h-7 w-7 items-center justify-center rounded-md opacity-80 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="h-0.5 w-full bg-black/5 dark:bg-white/10">
            <div
              className="h-full bg-[var(--status-amber-text)] transition-[width] duration-500 ease-linear"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
