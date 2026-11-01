import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getCalendarEventsServerFn,
  createCalendarEventServerFn,
} from '../api/events.server'
import { CalendarEventInput } from '../schemas/events.schema'

export const EVENTS_KEYS = {
  all: ['events'] as const,
  list: () => [...EVENTS_KEYS.all, 'list'] as const,
}

export function useCalendarEventsQuery() {
  return useQuery({
    queryKey: EVENTS_KEYS.list(),
    queryFn: async () => getCalendarEventsServerFn(),
    staleTime: 1000 * 60,
  })
}

export function useCreateCalendarEventMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (payload: CalendarEventInput) => {
      return createCalendarEventServerFn({ data: payload })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: EVENTS_KEYS.list() })
    },
  })
}
