/**
 * Client-Side Auth Hook & Zustand Store
 * Feature: 003-auth-rbac-system
 * @module modules/auth/hooks/useAuth
 */

import { useEffect, useState, useCallback } from 'react'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { safeJSONStorage } from '@/lib/storage/safeStorage'
import { purgeReadCachesOnLogout } from '@/lib/pwa/idb'
import { supabase } from '@/lib/supabase/client'
import {
  loginServerFn,
  logoutServerFn,
  forgotPasswordServerFn,
  resetPasswordServerFn,
  getCurrentSessionServerFn,
} from '../api/auth.server'
import type { LoginInput, ForgotPasswordInput, ResetPasswordInput } from '../schemas/auth.schema'
import type { AuthEmployeeProfile } from '../types/auth.types'

interface AuthStoreState {
  user: {
    id: string
    email: string
    emailConfirmedAt?: string | null
  } | null
  employeeProfile: AuthEmployeeProfile | null
  isAuthenticated: boolean
  isLoading: boolean
  isHydrated: boolean
  error: string | null
  setSession: (
    user: AuthStoreState['user'],
    employee: AuthEmployeeProfile | null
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
      isAuthenticated: false,
      isLoading: true,
      isHydrated: false,
      error: null,
      setSession: (user, employeeProfile) =>
        set({
          user,
          employeeProfile,
          isAuthenticated: !!user,
          isLoading: false,
          error: null,
        }),
      clearSession: () => {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem('app_auth_session_v1')
        }
        set({
          user: null,
          employeeProfile: null,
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
        isAuthenticated: state.isAuthenticated,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.setHydrated(true)
          state.isLoading = false
        }
      },
    }
  )
)

/**
 * Primary React hook for authentication in components
 */
export function useAuth() {
  const {
    user,
    employeeProfile,
    isAuthenticated,
    isLoading,
    isHydrated,
    error,
    setSession,
    clearSession,
    setError,
    setLoading,
  } = useAuthStore()

  // Initialize session restoration and Supabase listener
  useEffect(() => {
    let isMounted = true

    async function initAuth() {
      try {
        const { data: { session }, error: sessionError } =
          await supabase.auth.getSession()

        if (sessionError) {
          console.warn('[useAuth] Error fetching Supabase session:', sessionError)
          if (isMounted) clearSession()
          return
        }

        if (session?.user) {
          // If offline, preserve hydrated session so PWA reload works seamlessly
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            const hydrated = useAuthStore.getState()
            if (isMounted) {
              setSession(
                hydrated.user ?? {
                  id: session.user.id,
                  email: session.user.email || '',
                  emailConfirmedAt: session.user.email_confirmed_at,
                },
                hydrated.employeeProfile
              )
            }
            return
          }

          // Fetch linked employee profile from server with session token fallback
          const current = await getCurrentSessionServerFn({
            data: { accessToken: session.access_token },
          })
          if (isMounted) {
            if (current.isAuthenticated && current.user) {
              setSession(current.user, current.employee as any)
            } else {
              setSession(
                {
                  id: session.user.id,
                  email: session.user.email || '',
                  emailConfirmedAt: session.user.email_confirmed_at,
                },
                null
              )
            }
          }
        } else {
          if (isMounted) clearSession()
        }
      } catch (err) {
        const isOfflineError =
          (typeof navigator !== 'undefined' && !navigator.onLine) ||
          (err instanceof TypeError && err.message.toLowerCase().includes('fetch'))
        const hydrated = useAuthStore.getState()
        if (isOfflineError && hydrated.isAuthenticated && hydrated.user) {
          console.warn('[useAuth] Offline boot — preserving hydrated session until reconnect.')
          if (isMounted) {
            setLoading(false)
          }
          return
        }
        console.error('[useAuth] Initialization failed:', err)
        if (isMounted) clearSession()
      }
    }

    initAuth()

    // Listen to Supabase Auth state changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        const current = await getCurrentSessionServerFn({
          data: { accessToken: session.access_token },
        })
        if (isMounted) {
          setSession(
            current.user || {
              id: session.user.id,
              email: session.user.email || '',
              emailConfirmedAt: session.user.email_confirmed_at,
            },
            current.employee as any
          )
        }
      } else if (event === 'SIGNED_OUT') {
        if (isMounted) clearSession()
      } else if (event === 'TOKEN_REFRESHED') {
        // Token refreshed successfully
      }
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [setSession, clearSession])

  // Login action
  const login = useCallback(
    async (credentials: LoginInput) => {
      setLoading(true)
      setError(null)
      try {
        const response = await loginServerFn({ data: credentials })
        if (!response.success || !response.session) {
          setError(response.message || 'Authentication failed')
          return { success: false, message: response.message }
        }

        // Set session in client Supabase client for browser persistence
        if (response.session.accessToken && response.session.refreshToken) {
          await supabase.auth.setSession({
            access_token: response.session.accessToken,
            refresh_token: response.session.refreshToken,
          })
        }

        setSession(response.session.user, response.employeeProfile)
        return { success: true }
      } catch (err: any) {
        const msg = err.message || 'An unexpected error occurred during login'
        setError(msg)
        return { success: false, message: msg }
      }
    },
    [setLoading, setError, setSession]
  )

  // Logout action
  const logout = useCallback(async () => {
    setLoading(true)
    try {
      await logoutServerFn()
    } catch (err) {
      console.warn('[useAuth] Logout server function warning:', err)
    }
    try {
      await supabase.auth.signOut()
    } catch (err) {
      console.warn('[useAuth] Supabase signOut warning:', err)
    }
    try {
      // Multi-tenant security: wipe read caches immediately while keeping scoped unsynced offline queues
      await purgeReadCachesOnLogout()
    } catch (err) {
      console.warn('[useAuth] PWA read cache purge warning:', err)
    }
    clearSession()
    return { success: true }
  }, [setLoading, clearSession])

  // Forgot password action
  const forgotPassword = useCallback(async (payload: ForgotPasswordInput) => {
    try {
      const response = await forgotPasswordServerFn({ data: payload })
      return response
    } catch (err: any) {
      return {
        success: true,
        message: 'If an account exists with this email, a password reset link has been dispatched.',
      }
    }
  }, [])

  // Reset password action
  const resetPassword = useCallback(async (payload: ResetPasswordInput) => {
    try {
      const response = await resetPasswordServerFn({ data: payload })
      return response
    } catch (err: any) {
      return {
        success: false,
        message: err.message || 'Failed to update password',
      }
    }
  }, [])

  return {
    user,
    employeeProfile,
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

