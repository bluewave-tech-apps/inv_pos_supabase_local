/**
 * Reusable React Hooks for Client-Side Rate-Limit Countdowns & Throttling
 *
 * @module hooks/useRateLimit
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  extractRetryAfterSeconds,
  formatCountdown,
  isRateLimitError,
  type RateLimitPolicyId,
} from '@/lib/rate-limit/types'
import { useRateLimitStore } from '@/stores/rate-limit.store'

export interface RateLimitCooldownView {
  isLimited: boolean
  remainingSeconds: number
  totalSeconds: number
  progressPercent: number
  formattedCountdown: string
  message?: string
  policyId?: RateLimitPolicyId
  resetAtMs: number | null
}

/**
 * Subscribe to either a scoped cooldown (e.g. `'auth:login'`) or the global
 * active rate-limit cooldown, ticking once per second only while active.
 */
export function useRateLimitCooldown(scope?: string): RateLimitCooldownView {
  const activeEntry = useRateLimitStore((state) =>
    scope ? (state.scopedCooldowns[scope] ?? null) : state.activeCooldown,
  )
  const clearExpired = useRateLimitStore((state) => state.clearExpired)
  const [nowMs, setNowMs] = useState<number>(() => Date.now())

  const resetAtMs = activeEntry?.resetAtMs ?? null

  useEffect(() => {
    if (!resetAtMs) return
    const tickNow = Date.now()
    setNowMs(tickNow)
    if (resetAtMs <= tickNow) {
      clearExpired(tickNow)
      return
    }

    const timer = window.setInterval(() => {
      const current = Date.now()
      setNowMs(current)
      if (resetAtMs <= current) {
        clearExpired(current)
      }
    }, 1000)

    return () => {
      window.clearInterval(timer)
    }
  }, [resetAtMs, clearExpired])

  return useMemo(() => {
    if (!activeEntry || activeEntry.resetAtMs <= nowMs) {
      return {
        isLimited: false,
        remainingSeconds: 0,
        totalSeconds: 0,
        progressPercent: 0,
        formattedCountdown: '0s',
        message: undefined,
        policyId: undefined,
        resetAtMs: null,
      }
    }

    const remainingSeconds = Math.max(
      1,
      Math.ceil((activeEntry.resetAtMs - nowMs) / 1000),
    )
    const totalSeconds = Math.max(1, activeEntry.retryAfterSeconds)
    const progressPercent = Math.min(
      100,
      Math.max(0, Math.round((remainingSeconds / totalSeconds) * 100)),
    )

    return {
      isLimited: true,
      remainingSeconds,
      totalSeconds,
      progressPercent,
      formattedCountdown: formatCountdown(remainingSeconds),
      message: activeEntry.message,
      policyId: 'policyId' in activeEntry ? activeEntry.policyId : undefined,
      resetAtMs: activeEntry.resetAtMs,
    }
  }, [activeEntry, nowMs])
}

export interface UseRateLimitedActionOptions {
  scope?: string
  cooldownMs?: number
  onRateLimited?: (retryAfterSeconds: number) => void
}

/**
 * Wraps an async UI action with:
 * - In-flight deduplication (blocks concurrent clicks)
 * - Short client-side cooldown (`cooldownMs`) to prevent burst quota waste
 * - Automatic server `429` / `{ rateLimited: true }` scoped lockout wiring
 */
export function useRateLimitedAction<TArgs extends unknown[], TResult>(
  action: (...args: TArgs) => Promise<TResult>,
  options?: UseRateLimitedActionOptions,
) {
  const scope = options?.scope
  const cooldownMs = Math.max(0, options?.cooldownMs ?? 1000)
  const onRateLimited = options?.onRateLimited

  const serverCooldown = useRateLimitCooldown(scope)
  const [isRunning, setIsRunning] = useState(false)
  const [localCooldownUntilMs, setLocalCooldownUntilMs] = useState<number>(0)
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const inFlightRef = useRef(false)

  useEffect(() => {
    if (localCooldownUntilMs <= Date.now()) return
    setNowMs(Date.now())
    const timer = window.setInterval(() => {
      const current = Date.now()
      setNowMs(current)
      if (current >= localCooldownUntilMs) {
        window.clearInterval(timer)
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [localCooldownUntilMs])

  const localRemainingSeconds =
    localCooldownUntilMs > nowMs
      ? Math.max(1, Math.ceil((localCooldownUntilMs - nowMs) / 1000))
      : 0

  const remainingSeconds = Math.max(
    serverCooldown.remainingSeconds,
    localRemainingSeconds,
  )
  const isCoolingDown = remainingSeconds > 0
  const canExecute = !isRunning && !isCoolingDown

  const execute = useCallback(
    async (...args: TArgs): Promise<TResult | undefined> => {
      if (inFlightRef.current || serverCooldown.isLimited) {
        return undefined
      }
      if (localCooldownUntilMs > Date.now()) {
        return undefined
      }

      inFlightRef.current = true
      setIsRunning(true)

      try {
        const result = await action(...args)

        if (
          result &&
          typeof result === 'object' &&
          'rateLimited' in result &&
          (result as { rateLimited?: boolean }).rateLimited === true
        ) {
          const retrySec = extractRetryAfterSeconds(result, 30)
          if (scope) {
            useRateLimitStore
              .getState()
              .setScopedCooldown(
                scope,
                retrySec,
                (result as { message?: string }).message,
              )
          }
          onRateLimited?.(retrySec)
        } else if (cooldownMs > 0) {
          setLocalCooldownUntilMs(Date.now() + cooldownMs)
        }

        return result
      } catch (err) {
        if (isRateLimitError(err)) {
          const retrySec = extractRetryAfterSeconds(err, 30)
          if (scope) {
            useRateLimitStore
              .getState()
              .setScopedCooldown(
                scope,
                retrySec,
                err instanceof Error ? err.message : undefined,
              )
          }
          onRateLimited?.(retrySec)
        }
        throw err
      } finally {
        inFlightRef.current = false
        setIsRunning(false)
      }
    },
    [
      action,
      cooldownMs,
      localCooldownUntilMs,
      onRateLimited,
      scope,
      serverCooldown.isLimited,
    ],
  )

  return {
    execute,
    isRunning,
    isCoolingDown,
    remainingSeconds,
    formattedCountdown: formatCountdown(remainingSeconds),
    canExecute,
  }
}

/**
 * Leading + trailing throttle hook for high-frequency UI callbacks (search/filter/refresh).
 */
export function useThrottledCallback<T extends (...args: any[]) => any>(
  callback: T,
  delayMs: number,
): (...args: Parameters<T>) => void {
  const callbackRef = useRef(callback)
  callbackRef.current = callback

  const lastCalledAtRef = useRef(0)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const trailingArgsRef = useRef<Parameters<T> | null>(null)

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
        timeoutRef.current = null
      }
    }
  }, [])

  return useCallback(
    (...args: Parameters<T>) => {
      const now = Date.now()
      const elapsed = now - lastCalledAtRef.current

      if (elapsed >= delayMs) {
        lastCalledAtRef.current = now
        callbackRef.current(...args)
        return
      }

      trailingArgsRef.current = args
      if (!timeoutRef.current) {
        const remaining = Math.max(0, delayMs - elapsed)
        timeoutRef.current = setTimeout(() => {
          timeoutRef.current = null
          lastCalledAtRef.current = Date.now()
          if (trailingArgsRef.current) {
            const nextArgs = trailingArgsRef.current
            trailingArgsRef.current = null
            callbackRef.current(...nextArgs)
          }
        }, remaining)
      }
    },
    [delayMs],
  )
}
