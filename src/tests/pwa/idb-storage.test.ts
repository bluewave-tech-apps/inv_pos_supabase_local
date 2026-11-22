import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  createIdbZustandStorage,
  idbGet,
  idbSet,
  purgeReadCachesOnLogout,
  resetPwaDbHandleForTests,
} from '@/lib/pwa/idb'
import {
  findOfflineProductByBarcode,
  getOfflineProductCatalog,
  saveOfflineProductCatalog,
} from '@/lib/pwa/catalog-snapshot'
import { shouldPersistQueryKey } from '@/lib/pwa/query-persister'

describe('PWA IndexedDB Storage & Multi-Tenant Logout Security', () => {
  beforeEach(() => {
    resetPwaDbHandleForTests()
  })

  it('persists and retrieves catalog snapshots by barcode and SKU', async () => {
    await saveOfflineProductCatalog('comp-1', 'branch-1', [
      {
        id: 'prod-1',
        sku: 'SKU-001',
        barcode: '6221234567890',
        name: 'Arabica Coffee 250g',
        unitPrice: 120,
        availableQty: 42,
      },
    ])

    const snapshot = await getOfflineProductCatalog('comp-1', 'branch-1')
    expect(snapshot?.items).toHaveLength(1)

    const byBarcode = await findOfflineProductByBarcode('comp-1', 'branch-1', '6221234567890')
    expect(byBarcode?.id).toBe('prod-1')

    const bySku = await findOfflineProductByBarcode('comp-1', 'branch-1', 'sku-001')
    expect(bySku?.name).toBe('Arabica Coffee 250g')
  })

  it('purges read caches on logout while preserving POS and Stock Count offline queues', async () => {
    await idbSet('query_cache', 'tanstack_query_client_v1', { cached: true })
    await saveOfflineProductCatalog('comp-1', 'branch-1', [
      { id: 'p1', sku: 'S1', name: 'Item 1', unitPrice: 10 },
    ])
    await idbSet('pos_offline_queue', 'pos_offline_operations_queue_v1', JSON.stringify({
      state: { operations: [{ localOperationId: 'op-1', companyId: 'comp-1', status: 'QUEUED' }] },
    }))
    await idbSet('stock_count_offline_queue', 'stock-count-offline-cache', JSON.stringify({
      state: { queuedEntries: [{ queueId: 'q-1', companyId: 'comp-1', status: 'QUEUED' }] },
    }))

    await purgeReadCachesOnLogout()

    // Read caches MUST be wiped immediately
    expect(await idbGet('query_cache', 'tanstack_query_client_v1')).toBeUndefined()
    expect(await getOfflineProductCatalog('comp-1', 'branch-1')).toBeNull()

    // Unsynced offline queues MUST be preserved
    expect(await idbGet('pos_offline_queue', 'pos_offline_operations_queue_v1')).toBeDefined()
    expect(await idbGet('stock_count_offline_queue', 'stock-count-offline-cache')).toBeDefined()
  })

  it('supports Zustand StateStorage read/write/remove via IndexedDB', async () => {
    const storage = createIdbZustandStorage('pos_offline_queue')
    await storage.setItem('test_key', JSON.stringify({ ok: true }))
    const loaded = await storage.getItem('test_key')
    expect(loaded).toBe(JSON.stringify({ ok: true }))
    await storage.removeItem('test_key')
    expect(await storage.getItem('test_key')).toBeNull()
  })

  it('excludes sensitive auth/session query keys from TanStack Query persistence', () => {
    expect(shouldPersistQueryKey(['auth', 'session'])).toBe(false)
    expect(shouldPersistQueryKey(['current-user'])).toBe(false)
    expect(shouldPersistQueryKey(['products', 'list'])).toBe(true)
    expect(shouldPersistQueryKey(['pos-catalog', 'branch-1'])).toBe(true)
  })
})
