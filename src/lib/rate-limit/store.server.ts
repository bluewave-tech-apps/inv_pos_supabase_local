/**
 * Pluggable Rate-Limit Store & Bounded In-Memory Sliding-Window Engine
 *
 * Uses a weighted sliding-window counter algorithm for O(1) memory per bucket
 * and smooth boundary accuracy, with strict LRU eviction to prevent unbounded
 * memory growth under scans or bot floods.
 *
 * @module lib/rate-limit/store.server
 */

import type { RateLimitDecision, RateLimitPolicyId } from './types'

export interface RateLimitStoreStats {
  size: number
  maxEntries: number
  evictedCount: number
}

export interface RateLimitStore {
  consume(
    key: string,
    limit: number,
    windowMs: number,
    policyId: RateLimitPolicyId,
    nowMs?: number,
  ): Promise<RateLimitDecision> | RateLimitDecision
  peek(
    key: string,
    limit: number,
    windowMs: number,
    policyId: RateLimitPolicyId,
    nowMs?: number,
  ): Promise<RateLimitDecision> | RateLimitDecision
  reset(key?: string): Promise<void> | void
  getStats(): RateLimitStoreStats
}

interface SlidingWindowEntry {
  windowStartMs: number
  currentCount: number
  previousCount: number
  windowMs: number
  lastSeenMs: number
}

const DEFAULT_MAX_ENTRIES = 20_000
const PRUNE_WRITE_INTERVAL = 256

function parseMaxEntriesEnv(): number {
  const raw =
    typeof process !== 'undefined' ? process.env.RATE_LIMIT_STORE_MAX_KEYS : undefined
  if (!raw) return DEFAULT_MAX_ENTRIES
  const parsed = Number(raw.trim())
  if (!Number.isFinite(parsed) || parsed < 100) return DEFAULT_MAX_ENTRIES
  return Math.floor(parsed)
}

/**
 * Bounded LRU in-memory weighted sliding-window rate-limit store.
 */
export class InMemorySlidingWindowStore implements RateLimitStore {
  private readonly entries = new Map<string, SlidingWindowEntry>()
  private readonly maxEntries: number
  private evictedCount = 0
  private writeOps = 0

  constructor(maxEntries: number = parseMaxEntriesEnv()) {
    this.maxEntries = Math.max(1, Math.floor(maxEntries))
  }

  consume(
    key: string,
    limit: number,
    windowMs: number,
    policyId: RateLimitPolicyId,
    nowMs: number = Date.now(),
  ): RateLimitDecision {
    return this.evaluate(key, limit, windowMs, policyId, nowMs, true)
  }

  peek(
    key: string,
    limit: number,
    windowMs: number,
    policyId: RateLimitPolicyId,
    nowMs: number = Date.now(),
  ): RateLimitDecision {
    return this.evaluate(key, limit, windowMs, policyId, nowMs, false)
  }

  reset(key?: string): void {
    if (key === undefined) {
      this.entries.clear()
      this.evictedCount = 0
      this.writeOps = 0
      return
    }
    this.entries.delete(key)
  }

  getStats(): RateLimitStoreStats {
    return {
      size: this.entries.size,
      maxEntries: this.maxEntries,
      evictedCount: this.evictedCount,
    }
  }

  private evaluate(
    key: string,
    limit: number,
    windowMs: number,
    policyId: RateLimitPolicyId,
    nowMs: number,
    increment: boolean,
  ): RateLimitDecision {
    const safeWindowMs = Math.max(1000, Math.floor(windowMs))
    const safeLimit = Math.max(1, Math.floor(limit))
    const currentWindowStart = Math.floor(nowMs / safeWindowMs) * safeWindowMs
    const resetAtMs = currentWindowStart + safeWindowMs

    const existing = this.entries.get(key)
    let entry: SlidingWindowEntry

    if (existing) {
      // Refresh LRU order
      this.entries.delete(key)
      this.entries.set(key, existing)
      entry = this.rollWindow(existing, currentWindowStart, safeWindowMs, nowMs)
    } else {
      entry = {
        windowStartMs: currentWindowStart,
        currentCount: 0,
        previousCount: 0,
        windowMs: safeWindowMs,
        lastSeenMs: nowMs,
      }
    }

    const elapsedMs = Math.max(0, nowMs - currentWindowStart)
    const elapsedFraction = Math.min(1, elapsedMs / safeWindowMs)
    const previousWeight = 1 - elapsedFraction
    const weightedCount = entry.previousCount * previousWeight + entry.currentCount

    if (increment) {
      if (weightedCount + 1 > safeLimit) {
        this.entries.set(key, entry)
        this.maybeMaintainCapacity(nowMs)

        const retryAfterSeconds = this.computeRetryAfterSeconds(
          entry.previousCount,
          entry.currentCount,
          safeLimit,
          safeWindowMs,
          currentWindowStart,
          nowMs,
        )

        return {
          allowed: false,
          policyId,
          limit: safeLimit,
          remaining: 0,
          resetAtMs,
          retryAfterSeconds,
          key,
        }
      }

      entry.currentCount += 1
      entry.lastSeenMs = nowMs
      this.entries.set(key, entry)
      this.writeOps += 1
      this.maybeMaintainCapacity(nowMs)

      const newWeighted = entry.previousCount * previousWeight + entry.currentCount
      return {
        allowed: true,
        policyId,
        limit: safeLimit,
        remaining: Math.max(0, Math.floor(safeLimit - newWeighted)),
        resetAtMs,
        retryAfterSeconds: 0,
        key,
      }
    }

    const allowed = weightedCount < safeLimit
    const remaining = allowed ? Math.max(0, Math.floor(safeLimit - weightedCount)) : 0
    const retryAfterSeconds = allowed
      ? 0
      : this.computeRetryAfterSeconds(
          entry.previousCount,
          entry.currentCount,
          safeLimit,
          safeWindowMs,
          currentWindowStart,
          nowMs,
        )

    return {
      allowed,
      policyId,
      limit: safeLimit,
      remaining,
      resetAtMs,
      retryAfterSeconds,
      key,
    }
  }

  private rollWindow(
    entry: SlidingWindowEntry,
    currentWindowStart: number,
    windowMs: number,
    nowMs: number,
  ): SlidingWindowEntry {
    if (entry.windowStartMs === currentWindowStart && entry.windowMs === windowMs) {
      entry.lastSeenMs = nowMs
      return entry
    }

    if (
      entry.windowMs === windowMs &&
      entry.windowStartMs === currentWindowStart - windowMs
    ) {
      entry.previousCount = entry.currentCount
      entry.currentCount = 0
      entry.windowStartMs = currentWindowStart
      entry.lastSeenMs = nowMs
      return entry
    }

    entry.previousCount = 0
    entry.currentCount = 0
    entry.windowStartMs = currentWindowStart
    entry.windowMs = windowMs
    entry.lastSeenMs = nowMs
    return entry
  }

  private computeRetryAfterSeconds(
    previousCount: number,
    currentCount: number,
    limit: number,
    windowMs: number,
    currentWindowStart: number,
    nowMs: number,
  ): number {
    const maxWindowSec = Math.max(1, Math.ceil(windowMs / 1000))
    const nextWindowAtMs = currentWindowStart + windowMs

    // If currentCount alone already reaches or exceeds limit, wait until next window
    if (currentCount >= limit || previousCount <= 0) {
      return Math.min(maxWindowSec, Math.max(1, Math.ceil((nextWindowAtMs - nowMs) / 1000)))
    }

    // Solve previousCount * (1 - t/windowMs) + currentCount <= limit - 1
    // => 1 - t/windowMs <= (limit - 1 - currentCount) / previousCount
    // => t >= windowMs * (1 - (limit - 1 - currentCount) / previousCount)
    const allowedFromPrev = Math.max(0, limit - 1 - currentCount)
    const targetFraction = Math.min(1, Math.max(0, 1 - allowedFromPrev / previousCount))
    const targetMs = currentWindowStart + targetFraction * windowMs
    const waitMs = Math.max(1000, targetMs - nowMs)
    return Math.min(maxWindowSec, Math.max(1, Math.ceil(waitMs / 1000)))
  }

  private maybeMaintainCapacity(nowMs: number): void {
    if (this.writeOps % PRUNE_WRITE_INTERVAL === 0 || this.entries.size > this.maxEntries) {
      for (const [key, entry] of this.entries.entries()) {
        if (nowMs - entry.lastSeenMs > entry.windowMs * 2) {
          this.entries.delete(key)
        }
      }
    }

    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value
      if (oldestKey === undefined) break
      this.entries.delete(oldestKey)
      this.evictedCount += 1
    }
  }
}

let activeStore: RateLimitStore | null = null

export function getRateLimitStore(): RateLimitStore {
  if (!activeStore) {
    activeStore = new InMemorySlidingWindowStore()
  }
  return activeStore
}

export function setRateLimitStore(store: RateLimitStore): void {
  activeStore = store
}

export function resetRateLimitStore(): void {
  if (activeStore) {
    activeStore.reset()
  }
  activeStore = new InMemorySlidingWindowStore()
}
