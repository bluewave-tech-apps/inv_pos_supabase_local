import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isBrowserOffline, useConnectivityStore } from '@/lib/pwa/connectivity'
import { usePosOfflineQueueStore } from '@/modules/pos/stores/pos-offline-queue.store'

describe('SSR Connectivity & Offline Store Defaults', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('initializes useConnectivityStore deterministically as online in Node SSR', () => {
    const state = useConnectivityStore.getState()
    expect(state.status).toBe('online')
    expect(state.isBrowserOnline).toBe(true)
    expect(state.isServerReachable).toBe(true)
  })

  it('initializes usePosOfflineQueueStore.isOnline as strictly boolean true in Node SSR', () => {
    const state = usePosOfflineQueueStore.getState()
    expect(state.isOnline).toBe(true)
    expect(typeof state.isOnline).toBe('boolean')
  })

  it('isBrowserOffline returns false in Node.js even when navigator exists with navigator.onLine === undefined', () => {
    vi.stubGlobal('navigator', { onLine: undefined })
    expect(isBrowserOffline()).toBe(false)
  })

  it('isBrowserOffline reflects browser navigator.onLine only when window is defined', () => {
    vi.stubGlobal('window', {})
    vi.stubGlobal('navigator', { onLine: true })
    expect(isBrowserOffline()).toBe(false)

    vi.stubGlobal('navigator', { onLine: false })
    expect(isBrowserOffline()).toBe(true)
  })
})
