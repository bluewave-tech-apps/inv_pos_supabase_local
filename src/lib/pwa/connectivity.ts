/**
 * Hybrid Connectivity Monitor Store
 *
 * Combines browser `online`/`offline` events with an actual `/api/health`
 * reachability probe to eliminate false-positive LAN/Wi-Fi online states.
 */

import { create } from 'zustand'

export type ConnectivityStatus = 'online' | 'offline' | 'reconnecting' | 'auth_required'

interface ConnectivityState {
  status: ConnectivityStatus
  isBrowserOnline: boolean
  isServerReachable: boolean
  lastCheckedAt: string | null
  latencyMs: number | null
  consecutiveFailures: number
  setStatus: (status: ConnectivityStatus) => void
  recordProbeSuccess: (latencyMs: number) => void
  recordProbeFailure: () => void
  setBrowserOnline: (online: boolean) => void
}

/**
 * Returns `true` only when running in a browser whose `navigator.onLine`
 * explicitly reports `false`. Prevents Node.js v21+ (`navigator.onLine === undefined`)
 * from being treated as offline during SSR.
 */
export function isBrowserOffline(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    navigator.onLine === false
  )
}

export const useConnectivityStore = create<ConnectivityState>()((set) => ({
  status: 'online',
  isBrowserOnline: true,
  isServerReachable: true,
  lastCheckedAt: null,
  latencyMs: null,
  consecutiveFailures: 0,

  setStatus: (status) => set({ status }),

  recordProbeSuccess: (latencyMs) =>
    set((state) => ({
      isBrowserOnline: true,
      isServerReachable: true,
      status: state.status === 'auth_required' ? 'auth_required' : 'online',
      lastCheckedAt: new Date().toISOString(),
      latencyMs,
      consecutiveFailures: 0,
    })),

  recordProbeFailure: () =>
    set((state) => ({
      isServerReachable: false,
      status: 'offline',
      lastCheckedAt: new Date().toISOString(),
      consecutiveFailures: state.consecutiveFailures + 1,
    })),

  setBrowserOnline: (online) =>
    set((state) => ({
      isBrowserOnline: online,
      status: online
        ? state.isServerReachable
          ? state.status === 'auth_required'
            ? 'auth_required'
            : 'online'
          : 'reconnecting'
        : 'offline',
      isServerReachable: online ? state.isServerReachable : false,
    })),
}))

/**
 * Probes `/api/health` with a strict timeout to verify true backend reachability.
 */
export async function probeServerHealth(timeoutMs = 4000): Promise<boolean> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return true
  }

  if (isBrowserOffline()) {
    useConnectivityStore.getState().setBrowserOnline(false)
    return false
  }

  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  const startedAt = performance.now()

  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
      headers: { 'x-pwa-health-probe': '1' },
    })
    window.clearTimeout(timer)
    if (res.ok) {
      const latency = Math.round(performance.now() - startedAt)
      useConnectivityStore.getState().recordProbeSuccess(latency)
      return true
    }
    useConnectivityStore.getState().recordProbeFailure()
    return false
  } catch {
    window.clearTimeout(timer)
    useConnectivityStore.getState().recordProbeFailure()
    return false
  }
}
