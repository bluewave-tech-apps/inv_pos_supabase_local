/**
 * IndexedDB Persistence Layer for PWA Offline Storage
 *
 * Manages a single versioned database (`inv_pos_pwa_v1`) with dedicated object stores:
 * - `query_cache`: TanStack Query persisted read cache
 * - `catalog_snapshots`: POS offline product/barcode/customer/stock snapshots
 * - `pos_offline_queue`: Scoped POS offline operations (preserved on logout)
 * - `stock_count_offline_queue`: Scoped Stock Count offline entries (preserved on logout)
 */

import { openDB, type IDBPDatabase } from 'idb'
import type { StateStorage } from 'zustand/middleware'

export const PWA_DB_NAME = 'inv_pos_pwa_v1'
export const PWA_DB_VERSION = 1

export type PwaStoreName =
  | 'query_cache'
  | 'catalog_snapshots'
  | 'pos_offline_queue'
  | 'stock_count_offline_queue'

const ALL_STORES: PwaStoreName[] = [
  'query_cache',
  'catalog_snapshots',
  'pos_offline_queue',
  'stock_count_offline_queue',
]

let dbPromise: Promise<IDBPDatabase> | null = null

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined'
}

export async function getPwaDb(): Promise<IDBPDatabase> {
  if (!isIndexedDbAvailable()) {
    throw new Error('IndexedDB is not available in this environment.')
  }
  if (!dbPromise) {
    dbPromise = openDB(PWA_DB_NAME, PWA_DB_VERSION, {
      upgrade(db) {
        for (const store of ALL_STORES) {
          if (!db.objectStoreNames.contains(store)) {
            db.createObjectStore(store)
          }
        }
      },
    })
  }
  return dbPromise
}

export function resetPwaDbHandleForTests(): void {
  dbPromise = null
}

export async function idbGet<T = unknown>(
  storeName: PwaStoreName,
  key: string
): Promise<T | undefined> {
  if (!isIndexedDbAvailable()) return undefined
  const db = await getPwaDb()
  return (await db.get(storeName, key)) as T | undefined
}

export async function idbSet<T = unknown>(
  storeName: PwaStoreName,
  key: string,
  value: T
): Promise<void> {
  if (!isIndexedDbAvailable()) return
  const db = await getPwaDb()
  await db.put(storeName, value, key)
}

export async function idbDelete(storeName: PwaStoreName, key: string): Promise<void> {
  if (!isIndexedDbAvailable()) return
  const db = await getPwaDb()
  await db.delete(storeName, key)
}

export async function idbClear(storeName: PwaStoreName): Promise<void> {
  if (!isIndexedDbAvailable()) return
  const db = await getPwaDb()
  await db.clear(storeName)
}

/**
 * Creates a Zustand `StateStorage` backed by an IndexedDB object store,
 * with automatic one-time migration from a legacy `localStorage` key.
 */
export function createIdbZustandStorage(
  storeName: PwaStoreName,
  legacyLocalStorageKey?: string
): StateStorage {
  return {
    getItem: async (name: string): Promise<string | null> => {
      if (!isIndexedDbAvailable()) {
        if (typeof window !== 'undefined' && window.localStorage) {
          return window.localStorage.getItem(name)
        }
        return null
      }

      try {
        const existing = await idbGet<string>(storeName, name)
        if (existing !== undefined && existing !== null) {
          return typeof existing === 'string' ? existing : JSON.stringify(existing)
        }

        // One-time migration from legacy localStorage key if present
        const legacyKey = legacyLocalStorageKey ?? name
        if (typeof window !== 'undefined' && window.localStorage) {
          const legacyRaw = window.localStorage.getItem(legacyKey)
          if (legacyRaw) {
            await idbSet(storeName, name, legacyRaw)
            window.localStorage.removeItem(legacyKey)
            return legacyRaw
          }
        }
        return null
      } catch (err) {
        console.warn(`[pwa/idb] Failed reading ${storeName}/${name}:`, err)
        return null
      }
    },

    setItem: async (name: string, value: string): Promise<void> => {
      if (!isIndexedDbAvailable()) {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(name, value)
        }
        return
      }
      try {
        await idbSet(storeName, name, value)
      } catch (err) {
        console.warn(`[pwa/idb] Failed writing ${storeName}/${name}:`, err)
      }
    },

    removeItem: async (name: string): Promise<void> => {
      if (!isIndexedDbAvailable()) {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(name)
        }
        return
      }
      try {
        await idbDelete(storeName, name)
      } catch (err) {
        console.warn(`[pwa/idb] Failed removing ${storeName}/${name}:`, err)
      }
    },
  }
}

/**
 * Multi-tenant logout security helper:
 * Immediately purges all read caches (TanStack Query persisted cache,
 * POS catalog/customer snapshots, and Service Worker HTML page caches)
 * while PRESERVING scoped unsynced POS and Stock Count offline queues.
 */
export async function purgeReadCachesOnLogout(): Promise<void> {
  if (isIndexedDbAvailable()) {
    await Promise.all([
      idbClear('query_cache'),
      idbClear('catalog_snapshots'),
    ])
  }

  // Ask Service Worker to purge cached HTML pages (which may contain tenant data)
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration()
      reg?.active?.postMessage({ type: 'PURGE_READ_CACHES' })
    } catch {
      // Ignore if SW not registered
    }
  }

  if (typeof caches !== 'undefined') {
    try {
      await Promise.all([
        caches.delete('invpos-pages-v1'),
        caches.delete('invpos-images-v1'),
      ])
    } catch {
      // Ignore in restricted contexts
    }
  }
}
