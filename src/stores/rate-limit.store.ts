/**
 * Client-Side Rate-Limit Zustand Store (In-Memory)
 *
 * Tracks active global 429 cooldowns, per-action scoped cooldowns (e.g. auth forms),
 * and the latest observed server quota snapshot without persisting lockouts across
 * hard browser reloads.
 *
 * @module stores/rate-limit.store
 */

import { create } from 'zustand'
import type { RateLimitPolicyId, RateLimitQuotaSnapshot } from '@/lib/rate-limit/types'

export interface ActiveRateLimitCooldown {
  policyId?: RateLimitPolicyId
  endpoint?: string
  message?: string
  limit?: number
  remaining: number
  resetAtMs: number
  retryAfterSeconds: number
  startedAtMs: number
}

export interface ScopedRateLimitCooldown {
  scope: string
  resetAtMs: number
  retryAfterSeconds: number
  startedAtMs: number
  message?: string
}

export interface RecordRateLimitHitInput {
  policyId?: RateLimitPolicyId
  endpoint?: string
  message?: string
  limit?: number
  retryAfterSeconds: number
  resetAtMs?: number
  scope?: string
  nowMs?: number
}

interface RateLimitStoreState {
  activeCooldown: ActiveRateLimitCooldown | null
  scopedCooldowns: Record<string, ScopedRateLimitCooldown>
  lastQuota: RateLimitQuotaSnapshot | null
  bannerDismissedAtMs: number | null
  recordRateLimitHit: (hit: RecordRateLimitHitInput) => void
  recordQuotaHeaders: (quota: Omit<RateLimitQuotaSnapshot, 'updatedAtMs'> & { updatedAtMs?: number }) => void
  setScopedCooldown: (
    scope: string,
    retryAfterSeconds: number,
    message?: string,
    nowMs?: number,
  ) => void
  clearScopedCooldown: (scope: string) => void
  clearExpired: (nowMs?: number) => void
  dismissBanner: (nowMs?: number) => void
  reset: () => void
}

function clampRetrySeconds(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 1
  return Math.min(3600, Math.max(1, Math.ceil(seconds)))
}

export const useRateLimitStore = create<RateLimitStoreState>()((set, get) => ({
  activeCooldown: null,
  scopedCooldowns: {},
  lastQuota: null,
  bannerDismissedAtMs: null,

  recordRateLimitHit: (hit) => {
    const nowMs = hit.nowMs ?? Date.now()
    const retryAfterSeconds = clampRetrySeconds(hit.retryAfterSeconds)
    const incomingResetAtMs = hit.resetAtMs ?? nowMs + retryAfterSeconds * 1000
    const current = get().activeCooldown

    const shouldKeepCurrentEnd =
      current && current.resetAtMs > incomingResetAtMs && current.resetAtMs > nowMs

    const effectiveResetAtMs = shouldKeepCurrentEnd ? current.resetAtMs : incomingResetAtMs
    const effectiveRetrySec = Math.max(
      retryAfterSeconds,
      Math.ceil((effectiveResetAtMs - nowMs) / 1000),
    )

    const nextActive: ActiveRateLimitCooldown = {
      policyId: hit.policyId ?? current?.policyId,
      endpoint: hit.endpoint ?? current?.endpoint,
      message: hit.message ?? current?.message,
      limit: hit.limit ?? current?.limit,
      remaining: 0,
      resetAtMs: effectiveResetAtMs,
      retryAfterSeconds: effectiveRetrySec,
      startedAtMs: nowMs,
    }

    set((state) => {
      const nextScoped = { ...state.scopedCooldowns }
      if (hit.scope) {
        nextScoped[hit.scope] = {
          scope: hit.scope,
          resetAtMs: effectiveResetAtMs,
          retryAfterSeconds: effectiveRetrySec,
          startedAtMs: nowMs,
          message: hit.message,
        }
      }

      return {
        activeCooldown: nextActive,
        scopedCooldowns: nextScoped,
        bannerDismissedAtMs: null,
        lastQuota:
          hit.limit !== undefined
            ? {
                limit: hit.limit,
                remaining: 0,
                resetAtMs: effectiveResetAtMs,
                policyId: hit.policyId,
                updatedAtMs: nowMs,
              }
            : state.lastQuota,
      }
    })
  },

  recordQuotaHeaders: (quota) => {
    const current = get().lastQuota
    if (
      current &&
      current.limit === quota.limit &&
      current.remaining === quota.remaining &&
      current.policyId === quota.policyId &&
      Math.abs(current.resetAtMs - quota.resetAtMs) < 1000
    ) {
      return
    }

    set({
      lastQuota: {
        limit: quota.limit,
        remaining: quota.remaining,
        resetAtMs: quota.resetAtMs,
        policyId: quota.policyId,
        updatedAtMs: quota.updatedAtMs ?? Date.now(),
      },
    })
  },

  setScopedCooldown: (scope, retryAfterSeconds, message, nowMs = Date.now()) => {
    const safeSeconds = clampRetrySeconds(retryAfterSeconds)
    const resetAtMs = nowMs + safeSeconds * 1000
    set((state) => ({
      scopedCooldowns: {
        ...state.scopedCooldowns,
        [scope]: {
          scope,
          resetAtMs,
          retryAfterSeconds: safeSeconds,
          startedAtMs: nowMs,
          message,
        },
      },
    }))
  },

  clearScopedCooldown: (scope) => {
    set((state) => {
      if (!(scope in state.scopedCooldowns)) return state
      const next = { ...state.scopedCooldowns }
      delete next[scope]
      return { scopedCooldowns: next }
    })
  },

  clearExpired: (nowMs = Date.now()) => {
    set((state) => {
      const activeExpired =
        state.activeCooldown !== null && state.activeCooldown.resetAtMs <= nowMs

      let scopedChanged = false
      const nextScoped: Record<string, ScopedRateLimitCooldown> = {}
      for (const [key, entry] of Object.entries(state.scopedCooldowns)) {
        if (entry.resetAtMs > nowMs) {
          nextScoped[key] = entry
        } else {
          scopedChanged = true
        }
      }

      if (!activeExpired && !scopedChanged) {
        return state
      }

      return {
        activeCooldown: activeExpired ? null : state.activeCooldown,
        scopedCooldowns: scopedChanged ? nextScoped : state.scopedCooldowns,
      }
    })
  },

  dismissBanner: (nowMs = Date.now()) => {
    set({ bannerDismissedAtMs: nowMs })
  },

  reset: () => {
    set({
      activeCooldown: null,
      scopedCooldowns: {},
      lastQuota: null,
      bannerDismissedAtMs: null,
    })
  },
}))
