/**
 * Rate-Limit-Aware Action Button
 *
 * Wraps `@/components/ui/button` and automatically disables with a live
 * localized countdown label whenever the given `rateLimitScope` (or global
 * cooldown) is active.
 *
 * @module components/common/RateLimitCooldownButton
 */

import * as React from 'react'
import { Timer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button, type ButtonProps } from '@/components/ui/button'
import { useRateLimitCooldown } from '@/hooks/useRateLimit'
import { formatCountdown } from '@/lib/rate-limit/types'

export interface RateLimitCooldownButtonProps extends ButtonProps {
  rateLimitScope?: string
  cooldownSeconds?: number
  cooldownLabel?: string
}

export const RateLimitCooldownButton = React.forwardRef<
  HTMLButtonElement,
  RateLimitCooldownButtonProps
>(
  (
    {
      rateLimitScope,
      cooldownSeconds = 0,
      cooldownLabel,
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    const { t } = useTranslation()
    const scoped = useRateLimitCooldown(rateLimitScope)

    const effectiveSeconds = Math.max(scoped.remainingSeconds, cooldownSeconds)
    const isCoolingDown = effectiveSeconds > 0
    const countdown = formatCountdown(effectiveSeconds)

    return (
      <Button
        ref={ref}
        disabled={Boolean(disabled || isCoolingDown)}
        {...props}
      >
        {isCoolingDown ? (
          <>
            <Timer className="me-2 h-4 w-4" />
            <span>
              {cooldownLabel ??
                t('rateLimit.waitButtonLabel', {
                  countdown,
                  defaultValue: `Wait ${countdown}`,
                })}
            </span>
          </>
        ) : (
          children
        )}
      </Button>
    )
  },
)

RateLimitCooldownButton.displayName = 'RateLimitCooldownButton'
