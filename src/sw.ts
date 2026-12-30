/// <reference lib="webworker" />

import { clientsClaim } from 'workbox-core'
import { ExpirationPlugin } from 'workbox-expiration'
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { CacheFirst, NetworkFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies'

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>
}

const PAGES_CACHE = 'invpos-pages-v1'
const ASSETS_CACHE = 'invpos-assets-v1'
const IMAGES_CACHE = 'invpos-images-v1'
const SYNC_TAG = 'invpos-offline-sync'

// Precache Vite build assets, icons, manifest, and offline.html injected by workbox-build
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

// Never cache non-GET requests (mutations, checkout POSTs, sync POSTs); leave cross-origin requests to browser
registerRoute(
  ({ request, url }) => url.origin === self.location.origin && request.method !== 'GET',
  new NetworkOnly()
)

// Never cache same-origin API responses, health probes, or server functions; cross-origin Supabase requests bypass SW
registerRoute(
  ({ url }) =>
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_serverFn')),
  new NetworkOnly()
)

// Hashed static assets & fonts: CacheFirst (same-origin only)
registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/assets/') ||
      request.destination === 'script' ||
      request.destination === 'style' ||
      request.destination === 'font'),
  new CacheFirst({
    cacheName: ASSETS_CACHE,
    plugins: [
      new ExpirationPlugin({
        maxEntries: 200,
        maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
      }),
    ],
  })
)

// Images & icons: StaleWhileRevalidate (same-origin only)
registerRoute(
  ({ request, url }) =>
    url.origin === self.location.origin && request.destination === 'image',
  new StaleWhileRevalidate({
    cacheName: IMAGES_CACHE,
    plugins: [
      new ExpirationPlugin({
        maxEntries: 200,
        maxAgeSeconds: 14 * 24 * 60 * 60, // 14 days
      }),
    ],
  })
)

// SSR HTML Navigations: NetworkFirst with 3s timeout, falling back to cached page or /offline.html
// Reject private / no-store responses so sensitive authenticated pages are never cached.
const noPrivateHtmlCachePlugin = {
  cacheWillUpdate: async ({ response }: { response: Response }) => {
    if (!response || response.status !== 200) return null
    const cacheControl = (response.headers.get('cache-control') || '').toLowerCase()
    if (cacheControl.includes('no-store') || cacheControl.includes('private')) {
      return null
    }
    return response
  },
}

const navigationHandler = new NetworkFirst({
  cacheName: PAGES_CACHE,
  networkTimeoutSeconds: 3,
  plugins: [
    noPrivateHtmlCachePlugin,
    new ExpirationPlugin({
      maxEntries: 60,
      maxAgeSeconds: 7 * 24 * 60 * 60, // 7 days
    }),
  ],
})

registerRoute(
  new NavigationRoute(async (params) => {
    try {
      const response = await navigationHandler.handle(params)
      if (response) return response
    } catch {
      // Network failed and route wasn't cached
    }
    const cachedOffline = await caches.match('/offline.html')
    if (cachedOffline) return cachedOffline
    return new Response('Offline — please reconnect to continue.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }, {
    denylist: [/^\/api\//, /^\/_serverFn/],
  })
)

// Safe prompt-to-update lifecycle: only activate waiting SW when user clicks "Update now"
self.addEventListener('message', (event) => {
  if (!event.data || typeof event.data !== 'object') return

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
    clientsClaim()
  }

  if (event.data.type === 'PURGE_READ_CACHES') {
    event.waitUntil(
      Promise.all([
        caches.delete(PAGES_CACHE),
        caches.delete(IMAGES_CACHE),
      ])
    )
  }
})

// Chromium Background Sync API (progressive enhancement)
self.addEventListener('sync', (event: any) => {
  if (event.tag !== SYNC_TAG) return

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })

      // If any app tab is open, ask its foreground orchestrator to sync
      if (windowClients.length > 0) {
        for (const client of windowClients) {
          client.postMessage({ type: 'TRIGGER_OFFLINE_SYNC', source: 'background-sync' })
        }
        return
      }

      // No open tabs: replay directly from IndexedDB via REST endpoints (cookies included)
      await replayQueuesFromBackgroundSync()
    })()
  )
})

interface PersistedZustandEnvelope<T> {
  state?: T
  version?: number
}

async function readIdbStoreValue<T>(storeName: string, key: string): Promise<T | null> {
  return new Promise((resolve) => {
    const req = indexedDB.open('inv_pos_pwa_v1', 1)
    req.onerror = () => resolve(null)
    req.onsuccess = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(storeName)) {
        db.close()
        resolve(null)
        return
      }
      const tx = db.transaction(storeName, 'readonly')
      const getReq = tx.objectStore(storeName).get(key)
      getReq.onerror = () => {
        db.close()
        resolve(null)
      }
      getReq.onsuccess = () => {
        db.close()
        const raw = getReq.result
        if (typeof raw === 'string') {
          try {
            resolve(JSON.parse(raw) as T)
            return
          } catch {
            resolve(null)
            return
          }
        }
        resolve((raw as T) ?? null)
      }
    }
  })
}

async function replayQueuesFromBackgroundSync(): Promise<void> {
  try {
    const authEnvelope = await readIdbStoreValue<
      PersistedZustandEnvelope<{
        employeeProfile?: { companyId?: string | null } | null
      }>
    >('keyval', 'app_auth_session_v1').catch(() => null)
    const activeCompanyId = authEnvelope?.state?.employeeProfile?.companyId ?? null

    // 1. Replay POS offline queue if pending
    const posEnvelope = await readIdbStoreValue<
      PersistedZustandEnvelope<{
        operations?: Array<{
          localOperationId: string
          idempotencyKey: string
          companyId?: string | null
          posTerminalId: string
          posDeviceId?: string | null
          operationType: 'CHECKOUT' | 'CASH_MOVEMENT'
          offlineCreatedAt: string
          payload: Record<string, unknown>
          status: string
        }>
      }>
    >('pos_offline_queue', 'pos_offline_operations_queue_v1')

    const pendingPos = (posEnvelope?.state?.operations ?? []).filter(
      (op) =>
        (op.status === 'QUEUED' || op.status === 'FAILED') &&
        Boolean(op.companyId) &&
        (!activeCompanyId || op.companyId === activeCompanyId)
    )

    if (pendingPos.length > 0) {
      const byTerminal = new Map<string, typeof pendingPos>()
      for (const op of pendingPos) {
        const list = byTerminal.get(op.posTerminalId) ?? []
        list.push(op)
        byTerminal.set(op.posTerminalId, list)
      }

      for (const [terminalId, ops] of byTerminal.entries()) {
        const res = await fetch('/api/pos/offline/sync', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            posTerminalId: terminalId,
            posDeviceId: ops[0]?.posDeviceId ?? null,
            operations: ops.map((o) => ({
              localOperationId: o.localOperationId,
              idempotencyKey: o.idempotencyKey,
              operationType: o.operationType,
              offlineCreatedAt: o.offlineCreatedAt,
              payload: o.payload,
            })),
          }),
        })
        if (!res.ok) {
          throw new Error(`POS sync failed with HTTP ${res.status}`)
        }
      }
    }

    // 2. Replay Stock Count offline queue if pending
    const scEnvelope = await readIdbStoreValue<
      PersistedZustandEnvelope<{
        queuedEntries?: Array<Record<string, unknown>>
      }>
    >('stock_count_offline_queue', 'stock-count-offline-cache')

    const pendingCounts = (scEnvelope?.state?.queuedEntries ?? []).filter(
      (entry) =>
        Boolean(entry.companyId) &&
        (!activeCompanyId || String(entry.companyId) === activeCompanyId)
    )
    if (pendingCounts.length > 0) {
      const res = await fetch('/api/stock-count/offline/sync', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entries: pendingCounts }),
      })
      if (!res.ok) {
        throw new Error(`Stock count sync failed with HTTP ${res.status}`)
      }
    }
  } catch {
    // Allow browser Background Sync to retry on next backoff window
    throw new Error('Background sync deferred')
  }
}
