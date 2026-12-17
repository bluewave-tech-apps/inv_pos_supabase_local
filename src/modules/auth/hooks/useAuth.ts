/**
 * Client-Side Auth Hook & Zustand Store
 * Feature: 003-auth-rbac-system
 * @module modules/auth/hooks/useAuth
 */

import { useEffect, useCallback } from 'react'
import type { Session } from '@supabase/supabase-js'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { safeJSONStorage } from '@/lib/storage/safeStorage'
import { isBrowserOffline } from '@/lib/pwa/connectivity'
import { purgeAllClientSessionState } from '@/lib/pwa/session-purge'
import { extractRetryAfterSeconds, isRateLimitError } from '@/lib/rate-limit/types'
import { useRateLimitStore } from '@/stores/rate-limit.store'
import { useUIStore } from '@/stores/ui.store'
import { supabase } from '@/lib/supabase/client'
import {
  clearRouteSessionCache,
  primeRouteSessionCache,
} from '../utils/route-session-cache'
import {
  loginServerFn,
  logoutServerFn,
  forgotPasswordServerFn,
  resetPasswordServerFn,
  getCurrentSessionServerFn,
} from '../api/auth.server'
import type {
  LoginInput,
  ForgotPasswordInput,
  ResetPasswordInput,
} from '../schemas/auth.schema'
import type { AuthEmployeeProfile } from '../types/auth.types'
import type { TenantContext } from '@/modules/tenant-context/types/tenant-context.types'

interface AuthStoreState {
  user: {
    id: string
    email: string
    emailConfirmedAt?: string | null
  } | null
  employeeProfile: AuthEmployeeProfile | null
  tenantContext: TenantContext | null
  isAuthenticated: boolean
  isLoading: boolean
  isHydrated: boolean
  error: string | null
  setSession: (
    user: AuthStoreState['user'],
    employee: AuthEmployeeProfile | null,
    tenantContext?: TenantContext | null,
  ) => void
  clearSession: () => void
  setError: (error: string | null) => void
  setLoading: (loading: boolean) => void
  setHydrated: (hydrated: boolean) => void
}

export const useAuthStore = create<AuthStoreState>()(
  persist(
    (set) => ({
      user: null,
      employeeProfile: null,
      tenantContext: null,
      isAuthenticated: false,
      isLoading: true,
      isHydrated: false,
      error: null,
      setSession: (user, employeeProfile, tenantContext = null) =>
        set({
          user,
          employeeProfile,
          tenantContext,
          isAuthenticated: !!user,
          isLoading: false,
          error: null,
        }),
      clearSession: () => {
        clearRouteSessionCache()
        useUIStore.getState().setCommandSearchOpen(false)
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem('app_auth_session_v1')
        }
        set({
          user: null,
          employeeProfile: null,
          tenantContext: null,
          isAuthenticated: false,
          isLoading: false,
          error: null,
        })
      },
      setError: (error) => set({ error, isLoading: false }),
      setLoading: (isLoading) => set({ isLoading }),
      setHydrated: (isHydrated) => set({ isHydrated }),
    }),
    {
      name: 'app_auth_session_v1',
      storage: safeJSONStorage,
      partialize: (state) => ({
        user: state.user,
        employeeProfile: state.employeeProfile,
        tenantContext: state.tenantContext,
        isAuthenticated: state.isAuthenticated,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.setHydrated(true)
          state.isLoading = false
        }
      },
    },
  ),
)

// Singleton bootstrap state so multiple mounted components share one listener & sync
let authListenerInitialized = false
let inFlightSessionSync: Promise<void> | null = null
let suppressNextSignedInSyncUntil = 0

async function fetchServerSession(accessToken?: string) {
  return getCurrentSessionServerFn(
    accessToken
      ? { headers: { Authorization: `Bearer ${accessToken}` } }
      : undefined,
  )
}

async function syncSessionWithServer(session: Session): Promise<void> {
  if (inFlightSessionSync) {
    return inFlightSessionSync
  }

  inFlightSessionSync = (async () => {
    const store = useAuthStore.getState()

    if (isBrowserOffline()) {
      store.setSession(
        store.user ?? {
          id: session.user.id,
          email: session.user.email || '',
          emailConfirmedAt: session.user.email_confirmed_at,
        },
        store.employeeProfile,
        store.tenantContext,
      )
      return
    }

    const current = await fetchServerSession(session.access_token)

    if (current.isAuthenticated && current.user) {
      primeRouteSessionCache(current)
      store.setSession(current.user, current.employee, current.tenantContext ?? null)
      return
    }

    if (current.errorCode === 'DATABASE_UNAVAILABLE') {
      // Preserve hydrated client session during transient DB outages without wiping tokens
      useAuthStore.setState({
        isLoading: false,
        error:
          current.message ||
          'Unable to verify employee session due to a temporary service issue.',
      })
      return
    }

    // Server explicitly rejected/revoked session (e.g., ACCOUNT_DISABLED or invalid token)
    try {
      await supabase.auth.signOut()
    } catch {
      // Ignore client sign-out error while clearing local store
    }
    store.clearSession()
    if (current.message) {
      store.setError(current.message)
    }
  })().finally(() => {
    inFlightSessionSync = null
  })

  return inFlightSessionSync
}

async function initializeAuthSession(): Promise<void> {
  const store = useAuthStore.getState()
  try {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession()

    if (sessionError) {
      console.warn('[useAuth] Error fetching Supabase session:', sessionError)
      store.clearSession()
      return
    }

    if (session?.user) {
      await syncSessionWithServer(session)
    } else {
      store.clearSession()
    }
  } catch (err: unknown) {
    const isOfflineError =
      isBrowserOffline() ||
      (err instanceof TypeError && err.message.toLowerCase().includes('fetch'))
    if (isOfflineError && store.isAuthenticated && store.user) {
      console.warn(
        '[useAuth] Offline boot — preserving hydrated session until reconnect.',
      )
      store.setLoading(false)
      return
    }
    console.error('[useAuth] Initialization failed:', err)
    store.clearSession()
  }
}

function ensureAuthBootstrapInitialized(): void {
  if (typeof window === 'undefined' || authListenerInitialized) {
    return
  }
  authListenerInitialized = true

  void initializeAuthSession()

  supabase.auth.onAuthStateChange(async (event, session) => {
    try {
      if (event === 'SIGNED_IN' && session?.user) {
        if (Date.now() < suppressNextSignedInSyncUntil) {
          return
        }
        await syncSessionWithServer(session)
      } else if (event === 'SIGNED_OUT') {
        useAuthStore.getState().clearSession()
      }
    } catch (err: unknown) {
      console.error('[useAuth] Auth state listener failed:', err)
    }
  })
}

/**
 * Primary React hook for authentication in components
 */
export function useAuth() {
  const {
    user,
    employeeProfile,
    tenantContext,
    isAuthenticated,
    isLoading,
    isHydrated,
    error,
    setSession,
    clearSession,
    setError,
    setLoading,
  } = useAuthStore()

  useEffect(() => {
    ensureAuthBootstrapInitialized()
  }, [])

  // Login action
  const login = useCallback(
    async (credentials: LoginInput) => {
      setLoading(true)
      setError(null)
      try {
        const response = await loginServerFn({ data: credentials })
        if (!response.success || !response.session) {
          const msg = response.message || 'Authentication failed'
          setError(msg)
          if (response.rateLimited) {
            const retrySec = extractRetryAfterSeconds(response, 60)
            useRateLimitStore
              .getState()
              .setScopedCooldown('auth:login', retrySec, msg)
            return {
              success: false,
              rateLimited: true,
              retryAfterSeconds: retrySec,
              message: msg,
            }
          }
          return { success: false, message: msg }
        }

        // Set session in client Supabase client for browser persistence
        if (response.session.accessToken && response.session.refreshToken) {
          suppressNextSignedInSyncUntil = Date.now() + 3000
          try {
            const { error: setSessionError } = await supabase.auth.setSession({
              access_token: response.session.accessToken,
              refresh_token: response.session.refreshToken,
            })
            if (setSessionError) {
              throw setSessionError
            }
          } catch (sessionErr: unknown) {
            const rawMsg =
              sessionErr instanceof Error ? sessionErr.message : String(sessionErr)
            const isNetworkFetchError =
              sessionErr instanceof TypeError ||
              rawMsg.toLowerCase().includes('failed to fetch')
            const friendlyMsg = isNetworkFetchError
              ? 'Unable to complete browser authentication with the auth server. Please refresh the page and try again.'
              : rawMsg || 'Unable to establish browser authentication session.'
            setError(friendlyMsg)
            return { success: false, message: friendlyMsg }
          }
        }

        useRateLimitStore.getState().clearScopedCooldown('auth:login')
        primeRouteSessionCache({
          user: {
            id: response.session.user.id,
            email: response.session.user.email,
            emailConfirmedAt: response.session.user.emailConfirmedAt ?? null,
          },
          employee: response.employeeProfile,
          tenantContext: response.tenantContext ?? null,
          isAuthenticated: true,
        })
        setSession(
          response.session.user,
          response.employeeProfile,
          response.tenantContext ?? null,
        )
        return {
          success: true,
          tenantContext: response.tenantContext ?? null,
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'An unexpected error occurred during login'
        setError(msg)
        if (isRateLimitError(err)) {
          const retrySec = extractRetryAfterSeconds(err, 60)
          useRateLimitStore
            .getState()
            .setScopedCooldown('auth:login', retrySec, msg)
          return {
            success: false,
            rateLimited: true,
            retryAfterSeconds: retrySec,
            message: msg,
          }
        }
        return { success: false, message: msg }
      }
    },
    [setLoading, setError, setSession],
  )

  // Logout action
  const logout = useCallback(async () => {
    setLoading(true)
    try {
      const {
        data: { session: activeSession },
      } = await supabase.auth.getSession()
      await logoutServerFn(
        activeSession?.access_token
          ? { headers: { Authorization: `Bearer ${activeSession.access_token}` } }
          : undefined,
      )
    } catch (err) {
      console.warn('[useAuth] Logout server function warning:', err)
    }
    try {
      await supabase.auth.signOut()
    } catch (err) {
      console.warn('[useAuth] Supabase signOut warning:', err)
    }
    try {
      // Multi-tenant security: wipe read caches and session stores immediately while keeping scoped unsynced offline queues
      await purgeAllClientSessionState()
    } catch (err) {
      console.warn('[useAuth] PWA read cache purge warning:', err)
    }
    clearRouteSessionCache()
    clearSession()
    return { success: true }
  }, [setLoading, clearSession])

  // Forgot password action
  const forgotPassword = useCallback(async (payload: ForgotPasswordInput) => {
    try {
      const response = await forgotPasswordServerFn({ data: payload })
      if (
        response &&
        typeof response === 'object' &&
        'rateLimited' in response &&
        (response as { rateLimited?: boolean }).rateLimited
      ) {
        const retrySec = extractRetryAfterSeconds(response, 60)
        const msg =
          (response as { message?: string }).message ||
          `Too many password recovery requests. Please wait ${retrySec} seconds.`
        useRateLimitStore
          .getState()
          .setScopedCooldown('auth:forgot-password', retrySec, msg)
        return {
          success: false,
          rateLimited: true,
          retryAfterSeconds: retrySec,
          message: msg,
        }
      }
      return response
    } catch (err: unknown) {
      if (isRateLimitError(err)) {
        const retrySec = extractRetryAfterSeconds(err, 60)
        const msg =
          err instanceof Error
            ? err.message
            : `Too many password recovery requests. Please wait ${retrySec} seconds.`
        useRateLimitStore
          .getState()
          .setScopedCooldown('auth:forgot-password', retrySec, msg)
        return {
          success: false,
          rateLimited: true,
          retryAfterSeconds: retrySec,
          message: msg,
        }
      }
      return {
        success: true,
        message:
          'If an account exists with this email, a password reset link has been dispatched.',
      }
    }
  }, [])

  // Reset password action
  const resetPassword = useCallback(async (payload: ResetPasswordInput) => {
    try {
      const {
        data: { session: activeSession },
      } = await supabase.auth.getSession()
      const response = await resetPasswordServerFn({
        data: payload,
        ...(activeSession?.access_token
          ? { headers: { Authorization: `Bearer ${activeSession.access_token}` } }
          : {}),
      })
      if (
        response &&
        typeof response === 'object' &&
        'rateLimited' in response &&
        (response as { rateLimited?: boolean }).rateLimited
      ) {
        const retrySec = extractRetryAfterSeconds(response, 60)
        const msg =
          (response as { message?: string }).message ||
          `Too many password reset attempts. Please wait ${retrySec} seconds.`
        useRateLimitStore
          .getState()
          .setScopedCooldown('auth:reset-password', retrySec, msg)
        return {
          success: false,
          rateLimited: true,
          retryAfterSeconds: retrySec,
          message: msg,
        }
      }
      return response
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to update password'
      if (isRateLimitError(err)) {
        const retrySec = extractRetryAfterSeconds(err, 60)
        useRateLimitStore
          .getState()
          .setScopedCooldown('auth:reset-password', retrySec, msg)
        return {
          success: false,
          rateLimited: true,
          retryAfterSeconds: retrySec,
          message: msg,
        }
      }
      return {
        success: false,
        message: msg,
      }
    }
  }, [])

  return {
    user,
    employeeProfile,
    tenantContext,
    isAuthenticated,
    isLoading,
    isHydrated,
    error,
    login,
    logout,
    forgotPassword,
    resetPassword,
  }
}
