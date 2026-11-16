import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getNotificationsFn,
  markAllNotificationsReadFn,
  markNotificationReadFn,
} from './notifications.server'

export const notificationQueryKeys = {
  all: ['app-notifications'] as const,
}

export function useNotifications(enabled = true) {
  return useQuery({
    queryKey: notificationQueryKeys.all,
    queryFn: () => getNotificationsFn({ data: { limit: 20 } }),
    enabled,
    refetchInterval: 30_000,
  })
}

export function useMarkNotificationRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => markNotificationReadFn({ data: { id } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationQueryKeys.all })
    },
  })
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => markAllNotificationsReadFn(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: notificationQueryKeys.all })
    },
  })
}
