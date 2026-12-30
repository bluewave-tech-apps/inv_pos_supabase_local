/**
 * Complete Client-Side Session Purge Helper (Shared POS Terminal Hygiene)
 *
 * Clears all volatile caches, persisted stores, and sensitive localStorage keys
 * during logout/user switch while intentionally preserving multi-tenant scoped
 * unsynced offline queues (which are strictly isolated by active companyId).
 */
import type { QueryClient } from '@tanstack/react-query'
import { purgeReadCachesOnLogout } from './idb'

const SENSITIVE_LOCAL_STORAGE_EXACT_KEYS = [
  'app_pos_cart_v1',
  'product-catalog-filters',
  'app_auth_session_v1',
  'pos_operator_context_v1',
]

export async function purgeAllClientSessionState(queryClient?: QueryClient | null): Promise<void> {
  if (queryClient) {
    try {
      queryClient.clear()
    } catch {
      // Ignore QueryClient cleanup errors
    }
  }

  try {
    const [{ usePOSCartStore }, { usePosOperatorStore }] = await Promise.all([
      import('@/modules/pos/stores/pos-cart.store'),
      import('@/modules/pos/stores/pos-operator.store'),
    ])
    usePOSCartStore.getState().clearCart()
    usePosOperatorStore.getState().clearOperatorSession()
  } catch {
    // Ignore store cleanup errors outside browser / partial test mocks
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      for (const key of SENSITIVE_LOCAL_STORAGE_EXACT_KEYS) {
        window.localStorage.removeItem(key)
      }
      const dynamicKeys: string[] = []
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i)
        if (key && key.startsWith('pos_pricing_cache_')) {
          dynamicKeys.push(key)
        }
      }
      for (const key of dynamicKeys) {
        window.localStorage.removeItem(key)
      }
    } catch {
      // Ignore storage restrictions
    }
  }

  await purgeReadCachesOnLogout()
}
