/**
 * TanStack Query IndexedDB Persister
 * Persists read-only query snapshots to IndexedDB (`query_cache` store)
 * while excluding sensitive auth/session queries.
 */

import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client'
import { idbDelete, idbGet, idbSet } from './idb'

export const QUERY_CACHE_KEY = 'tanstack_query_client_v1'
export const QUERY_CACHE_BUSTER = 'invpos-pwa-v1'
export const QUERY_CACHE_MAX_AGE_MS = 1000 * 60 * 60 * 24 // 24 hours

const ALLOWED_PERSISTED_QUERY_PREFIXES = new Set([
  'products',
  'pos-catalog',
  'pos-products',
  'pos-effective-settings',
  'pos-terminal-payment-methods',
  'categories',
  'brands',
  'units',
  'lookups',
])

export function shouldPersistQueryKey(queryKey: readonly unknown[]): boolean {
  const first = String(queryKey[0] ?? '').toLowerCase()
  return ALLOWED_PERSISTED_QUERY_PREFIXES.has(first)
}

export function createIdbQueryPersister(): Persister {
  return {
    persistClient: async (client: PersistedClient) => {
      try {
        await idbSet('query_cache', QUERY_CACHE_KEY, client)
      } catch (err) {
        console.warn('[pwa/query-persister] Failed to persist query cache:', err)
      }
    },
    restoreClient: async () => {
      try {
        return await idbGet<PersistedClient>('query_cache', QUERY_CACHE_KEY)
      } catch (err) {
        console.warn('[pwa/query-persister] Failed to restore query cache:', err)
        return undefined
      }
    },
    removeClient: async () => {
      try {
        await idbDelete('query_cache', QUERY_CACHE_KEY)
      } catch (err) {
        console.warn('[pwa/query-persister] Failed to clear query cache:', err)
      }
    },
  }
}
