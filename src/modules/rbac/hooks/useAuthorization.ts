/**
 * Client-Side Authorization React Hooks
 * Feature: 003-auth-rbac-system
 * @module modules/rbac/hooks/useAuthorization
 */

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { isBrowserOffline } from '@/lib/pwa/connectivity'
import { useAuthStore } from '@/modules/auth/hooks/useAuth'
import { getMyAuthorizationServerFn } from '../services/authorization.server'
import type { UserAuthorizationProfile } from '../types/rbac.types'

export const AUTH_PROFILE_QUERY_KEY = ['auth', 'authorization-profile'] as const

/**
 * Main authorization hook providing reactive access to effective permissions,
 * active roles, accessible screens, and scoping.
 */
export function useAuthorization() {
  const queryClient = useQueryClient()
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)

  const {
    data: profile,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: AUTH_PROFILE_QUERY_KEY,
    queryFn: () => getMyAuthorizationServerFn(),
    enabled: isAuthenticated && !isBrowserOffline(),
    staleTime: 60 * 1000, // Cache for 1 minute before refetching in background
    refetchOnWindowFocus: true,
  })

  const effectivePermissions = profile?.effectivePermissions || []
  const accessibleScreens = profile?.accessibleScreens || []
  const accessibleModules = profile?.accessibleModules || []

  const hasPermission = (permissionKey: string): boolean => {
    if (!profile) return false
    if (effectivePermissions.includes('*') || effectivePermissions.includes('system.super_admin')) {
      return true
    }
    return effectivePermissions.includes(permissionKey)
  }

  const hasAnyPermission = (permissionKeys: string[]): boolean => {
    if (!profile) return false
    if (effectivePermissions.includes('*') || effectivePermissions.includes('system.super_admin')) {
      return true
    }
    return permissionKeys.some((k) => effectivePermissions.includes(k))
  }

  const hasAllPermissions = (permissionKeys: string[]): boolean => {
    if (!profile) return false
    if (effectivePermissions.includes('*') || effectivePermissions.includes('system.super_admin')) {
      return true
    }
    return permissionKeys.every((k) => effectivePermissions.includes(k))
  }

  const canAccessScreen = (screenKey: string): boolean => {
    if (!profile) return false
    if (effectivePermissions.includes('*') || effectivePermissions.includes('system.super_admin')) {
      return true
    }
    return accessibleScreens.includes(screenKey)
  }

  const canAccessModule = (moduleKey: string): boolean => {
    if (!profile) return false
    if (effectivePermissions.includes('*') || effectivePermissions.includes('system.super_admin')) {
      return true
    }
    return (
      accessibleModules.includes(moduleKey) ||
      effectivePermissions.some((p) => p.startsWith(`${moduleKey}.`))
    )
  }

  const invalidateAuthorization = () => {
    queryClient.invalidateQueries({ queryKey: AUTH_PROFILE_QUERY_KEY })
  }

  return {
    profile,
    isLoading,
    isFetching,
    error,
    effectivePermissions,
    accessibleScreens,
    accessibleModules,
    roles: profile?.roles || [],
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    canAccessScreen,
    canAccessModule,
    refetch,
    invalidateAuthorization,
  }
}

/**
 * Targeted hook for checking a single granular permission
 */
export function usePermission(permissionKey: string) {
  const { hasPermission, isLoading } = useAuthorization()
  return {
    allowed: hasPermission(permissionKey),
    isLoading,
  }
}

/**
 * Targeted hook for checking access to a specific screen route
 */
export function useScreenAccess(screenKey: string) {
  const { canAccessScreen, isLoading } = useAuthorization()
  return {
    allowed: canAccessScreen(screenKey),
    isLoading,
  }
}

