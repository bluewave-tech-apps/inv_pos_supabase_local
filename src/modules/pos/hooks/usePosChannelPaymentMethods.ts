/**
 * Shared Hook for Effective Sales Channel & Terminal Payment Methods in POS
 * Used by /pos, /pos/checkout, and /pos/terminal/$terminalId
 */

import { useQuery } from '@tanstack/react-query'
import { getPosEffectivePaymentMethodsServerFn } from '../api/pos-settings.api'
import type { PosEffectivePaymentMethodsResponse } from '../types/pos.types'

export function usePosChannelPaymentMethods(terminalId?: string | null) {
  const query = useQuery<PosEffectivePaymentMethodsResponse>({
    queryKey: ['pos-effective-payment-methods', terminalId ?? ''],
    enabled: Boolean(terminalId),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    queryFn: () =>
      getPosEffectivePaymentMethodsServerFn({
        data: { terminalId: terminalId ?? '' },
      }),
  })

  return {
    methods: query.data?.methods ?? [],
    hasLoaded: Boolean(query.data),
    channelHasConfiguredMethods: query.data?.channelHasConfiguredMethods ?? false,
    salesChannelId: query.data?.salesChannelId ?? null,
    salesChannelCode: query.data?.salesChannelCode ?? null,
    salesChannelName: query.data?.salesChannelName ?? null,
    salesChannelNameAr: query.data?.salesChannelNameAr ?? null,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}
