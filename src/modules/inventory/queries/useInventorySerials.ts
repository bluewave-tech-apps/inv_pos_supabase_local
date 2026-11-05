/**
 * TanStack Query Hooks for Serial Number Registry & Lifecycle
 * Feature: 006-inventory-items-tracking (US6 / T054)
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getSerialNumbersServerFn,
  registerSerialNumbersServerFn,
  transitionSerialStatusServerFn,
  lookupSerialServerFn,
} from '../api/inventory-serials.server'
import type {
  RegisterSerialNumbersInput,
  TransitionSerialStatusInput,
  ListSerialNumbersQueryInput,
} from '../schemas/inventory-serial.schema'

export const inventorySerialKeys = {
  all: ['inventory-serials'] as const,
  list: (filters?: ListSerialNumbersQueryInput) =>
    [...inventorySerialKeys.all, 'list', filters ?? {}] as const,
  lookup: (serialNumber: string) => [...inventorySerialKeys.all, 'lookup', serialNumber] as const,
}

export function useSerialNumbersQuery(filters?: ListSerialNumbersQueryInput) {
  return useQuery({
    queryKey: inventorySerialKeys.list(filters),
    queryFn: () => getSerialNumbersServerFn({ data: filters ?? {} }),
  })
}

export function useLookupSerialQuery(serialNumber: string) {
  return useQuery({
    queryKey: inventorySerialKeys.lookup(serialNumber),
    queryFn: () => lookupSerialServerFn({ data: { serialNumber } }),
    enabled: Boolean(serialNumber && serialNumber.trim().length > 0),
  })
}

export function useRegisterSerialNumbersMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: RegisterSerialNumbersInput) =>
      registerSerialNumbersServerFn({ data: input }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: inventorySerialKeys.all })
      queryClient.invalidateQueries({
        queryKey: ['inventory-items', 'detail', variables.inventoryItemId],
      })
    },
  })
}

export function useTransitionSerialStatusMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: TransitionSerialStatusInput) =>
      transitionSerialStatusServerFn({ data: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: inventorySerialKeys.all })
    },
  })
}

