/**
 * Global Tenant Context Provider
 * Synchronizes server-resolved TenantContext across the application shell
 * and subscribes to live invalidation events.
 *
 * @module modules/tenant-context/components/TenantContextProvider
 */

import { createContext, useContext, useEffect, type ReactNode } from 'react'
import { useAuthStore } from '@/modules/auth/hooks/useAuth'
import { useTenantContextQuery } from '../hooks/useTenantContext'
import type { TenantContext } from '../types/tenant-context.types'

interface TenantContextValue {
  tenantContext: TenantContext | null
  isLoading: boolean
  refetch: () => Promise<unknown>
}

const TenantReactContext = createContext<TenantContextValue>({
  tenantContext: null,
  isLoading: false,
  refetch: async () => undefined,
})

export function TenantContextProvider({ children }: { children: ReactNode }) {
  const storeContext = useAuthStore((s) => s.tenantContext)
  const query = useTenantContextQuery()

  useEffect(() => {
    if (query.data) {
      useAuthStore.setState({ tenantContext: query.data })
    }
  }, [query.data])

  const value: TenantContextValue = {
    tenantContext: query.data ?? storeContext ?? null,
    isLoading: query.isLoading,
    refetch: query.refetch,
  }

  return (
    <TenantReactContext.Provider value={value}>
      {children}
    </TenantReactContext.Provider>
  )
}

export function useTenantContext(): TenantContextValue {
  return useContext(TenantReactContext)
}
