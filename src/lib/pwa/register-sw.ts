/**
 * Service Worker Registration, Safe Prompt-to-Update & Background Sync Trigger
 */

import { create } from 'zustand'
import type { Workbox } from 'workbox-window'

export const BACKGROUND_SYNC_TAG = 'invpos-offline-sync'

interface SwUpdateState {
  isRegistered: boolean
  hasUpdate: boolean
  isUpdating: boolean
  registrationError: string | null
  setRegistered: (registered: boolean) => void
  setHasUpdate: (hasUpdate: boolean) => void
  setUpdating: (updating: boolean) => void
  setError: (error: string | null) => void
}

export const useSwUpdateStore = create<SwUpdateState>()((set) => ({
  isRegistered: false,
  hasUpdate: false,
  isUpdating: false,
  registrationError: null,
  setRegistered: (isRegistered) => set({ isRegistered }),
  setHasUpdate: (hasUpdate) => set({ hasUpdate }),
  setUpdating: (isUpdating) => set({ isUpdating }),
  setError: (registrationError) => set({ registrationError }),
}))

let wbInstance: Workbox | null = null
let swRegistration: ServiceWorkerRegistration | null = null

export async function registerPwaServiceWorker(
  onBackgroundSyncMessage?: () => void
): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return
  }

  // Register in production, or in dev if explicitly enabled via VITE_ENABLE_DEV_SW=true
  const isProd = import.meta.env.PROD
  const devEnabled = import.meta.env.VITE_ENABLE_DEV_SW === 'true'
  if (!isProd && !devEnabled) {
    return
  }

  if (wbInstance) return

  try {
    const { Workbox } = await import('workbox-window')
    const wb = new Workbox('/sw.js', { scope: '/' })
    wbInstance = wb

    wb.addEventListener('waiting', () => {
      useSwUpdateStore.getState().setHasUpdate(true)
    })

    wb.addEventListener('controlling', () => {
      if (useSwUpdateStore.getState().isUpdating) {
        window.location.reload()
      }
    })

    if (onBackgroundSyncMessage) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data?.type === 'TRIGGER_OFFLINE_SYNC') {
          onBackgroundSyncMessage()
        }
      })
    }

    swRegistration = (await wb.register()) ?? null
    useSwUpdateStore.getState().setRegistered(!!swRegistration)

    // Periodically check for SW updates (every 30 minutes)
    window.setInterval(() => {
      swRegistration?.update().catch(() => {})
    }, 30 * 60 * 1000)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Service Worker registration failed'
    console.warn('[pwa/sw] Registration skipped or failed:', msg)
    useSwUpdateStore.getState().setError(msg)
  }
}

export function applyPendingSwUpdate(): void {
  if (!wbInstance) {
    window.location.reload()
    return
  }
  useSwUpdateStore.getState().setUpdating(true)
  wbInstance.messageSkipWaiting()
}

/**
 * Registers a Chromium Background Sync tag when supported.
 * Silently no-ops on Safari/Firefox (which rely on the foreground orchestrator).
 */
export async function requestBackgroundSync(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return false
  }
  try {
    const reg = swRegistration ?? (await navigator.serviceWorker.ready)
    if (reg && 'sync' in reg) {
      await (reg as ServiceWorkerRegistration & { sync: { register: (tag: string) => Promise<void> } }).sync.register(
        BACKGROUND_SYNC_TAG
      )
      return true
    }
  } catch {
    // Background Sync unsupported or denied; foreground orchestrator handles replay
  }
  return false
}
