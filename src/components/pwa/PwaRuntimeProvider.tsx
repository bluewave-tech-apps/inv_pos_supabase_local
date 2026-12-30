/**
 * PWA Runtime Provider
 *
 * Mounts once at the root of the client app to:
 * 1. Register the Workbox Service Worker
 * 2. Monitor real connectivity via `online`/`offline` events + `/api/health` heartbeat
 * 3. Trigger automatic offline-to-online sync on reconnect, tab focus, periodic timer,
 *    and Service Worker Background Sync messages
 * 4. Render the safe prompt-to-update toast
 */

import React, { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { isBrowserOffline, probeServerHealth, useConnectivityStore } from '@/lib/pwa/connectivity'
import {
  installGlobalRateLimitInterceptor,
  uninstallGlobalRateLimitInterceptor,
} from '@/lib/rate-limit/client-interceptor'
import { registerPwaServiceWorker } from '@/lib/pwa/register-sw'
import { getPendingOfflineCounts, runOfflineSyncCycle } from '@/lib/pwa/sync-orchestrator'
import { useAuthStore } from '@/modules/auth/hooks/useAuth'
import { usePosOfflineQueueStore } from '@/modules/pos/stores/pos-offline-queue.store'
import { PwaUpdateToast } from './PwaUpdateToast'

interface PwaRuntimeProviderProps {
  children: React.ReactNode
}

export function PwaRuntimeProvider({ children }: PwaRuntimeProviderProps) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (typeof window === 'undefined') return

    // 0. Install global browser fetch interceptor for /api/* & /_serverFn* 429 handling
    installGlobalRateLimitInterceptor()

    // Sync real browser connectivity after hydration completes so SSR and initial render agree
    if (isBrowserOffline()) {
      useConnectivityStore.getState().setBrowserOnline(false)
      usePosOfflineQueueStore.getState().setOnlineStatus(false)
    }

    const triggerSync = (silent = false) => {
      void runOfflineSyncCycle({ queryClient, silent })
    }

    // 1. Register Workbox Service Worker
    void registerPwaServiceWorker(() => triggerSync(true))

    const getScopeId = () => {
      const profile = useAuthStore.getState().employeeProfile
      return profile?.companyId ?? profile?.primaryBranchId ?? null
    }

    // 2. Initial health probe & sync if online with pending ops
    void probeServerHealth().then((reachable) => {
      usePosOfflineQueueStore.getState().setOnlineStatus(reachable)
      if (reachable) {
        if (getPendingOfflineCounts(getScopeId()).totalPending > 0) {
          triggerSync(true)
        }
      }
    })

    // 3. Browser connectivity listeners
    const handleOnline = async () => {
      useConnectivityStore.getState().setBrowserOnline(true)
      const reachable = await probeServerHealth()
      usePosOfflineQueueStore.getState().setOnlineStatus(reachable)
      if (reachable) {
        triggerSync(false)
      }
    }

    const handleOffline = () => {
      useConnectivityStore.getState().setBrowserOnline(false)
      usePosOfflineQueueStore.getState().setOnlineStatus(false)
    }

    const handleVisibility = async () => {
      if (document.visibilityState !== 'visible') return
      const reachable = await probeServerHealth()
      usePosOfflineQueueStore.getState().setOnlineStatus(reachable)
      if (reachable) {
        if (getPendingOfflineCounts(getScopeId()).totalPending > 0) {
          triggerSync(true)
        }
      }
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleVisibility)

    // 4. Periodic heartbeat & pending queue sync (every 60s)
    const intervalId = window.setInterval(async () => {
      if (document.visibilityState !== 'visible') return
      const pending = getPendingOfflineCounts(getScopeId()).totalPending
      const currentStatus = useConnectivityStore.getState().status

      if (pending > 0 || currentStatus !== 'online') {
        const reachable = await probeServerHealth()
        usePosOfflineQueueStore.getState().setOnlineStatus(reachable)
        if (reachable && pending > 0) {
          triggerSync(true)
        }
      }
    }, 60_000)

    return () => {
      uninstallGlobalRateLimitInterceptor()
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.clearInterval(intervalId)
    }
  }, [queryClient])

  return (
    <>
      {children}
      <PwaUpdateToast />
    </>
  )
}
