import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'
import {
  loginServerFn,
  forgotPasswordServerFn,
  getCurrentSessionServerFn,
} from '../api/auth.server'
import { LoginInput, ForgotPasswordInput } from '../schemas/auth.schema'

export const AUTH_KEYS = {
  all: ['auth'] as const,
  session: () => [...AUTH_KEYS.all, 'session'] as const,
}

export function useSessionQuery() {
  return useQuery({
    queryKey: AUTH_KEYS.session(),
    queryFn: async () => {
      if (typeof window !== 'undefined') {
        const {
          data: { session },
        } = await supabase.auth.getSession()
        if (session?.access_token) {
          return getCurrentSessionServerFn({
            headers: { Authorization: `Bearer ${session.access_token}` },
          })
        }
      }
      return getCurrentSessionServerFn()
    },
    staleTime: 1000 * 60 * 5,
  })
}

export function useLoginMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (credentials: LoginInput) => {
      return loginServerFn({ data: credentials })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: AUTH_KEYS.session() })
    },
  })
}

export function useForgotPasswordMutation() {
  return useMutation({
    mutationFn: async (payload: ForgotPasswordInput) => {
      return forgotPasswordServerFn({ data: payload })
    },
  })
}
