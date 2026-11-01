import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  loginServerFn,
  registerServerFn,
  forgotPasswordServerFn,
  getCurrentSessionServerFn,
} from '../api/auth.server'
import { LoginInput, RegisterInput, ForgotPasswordInput } from '../schemas/auth.schema'

export const AUTH_KEYS = {
  all: ['auth'] as const,
  session: () => [...AUTH_KEYS.all, 'session'] as const,
}

export function useSessionQuery() {
  return useQuery({
    queryKey: AUTH_KEYS.session(),
    queryFn: async () => getCurrentSessionServerFn(),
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

export function useRegisterMutation() {
  return useMutation({
    mutationFn: async (payload: RegisterInput) => {
      return registerServerFn({ data: payload })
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
