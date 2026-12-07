import type { QueryClient } from '@tanstack/react-query';
import { INVENTORY_LEDGER_KEYS } from '../queries/useInventoryLedger';

/**
 * Invalidates all TanStack Query caches affected by stock balance, transfer,
 * reservation, reconciliation, or ledger mutations so UI screens reflect changes
 * immediately despite the global 5-minute staleTime.
 */
export async function invalidateStockQueries(queryClient: QueryClient): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['stock-balances'] }),
    queryClient.invalidateQueries({ queryKey: ['stock-balance-dimensions'] }),
    queryClient.invalidateQueries({ queryKey: ['inventory-transactions'] }),
    queryClient.invalidateQueries({ queryKey: INVENTORY_LEDGER_KEYS.all }),
    queryClient.invalidateQueries({ queryKey: ['stock-availability'] }),
    queryClient.invalidateQueries({ queryKey: ['store-availability'] }),
    queryClient.invalidateQueries({ queryKey: ['pending-transfer-dispatches'] }),
    queryClient.invalidateQueries({ queryKey: ['transfer-dispatch-detail'] }),
    queryClient.invalidateQueries({ queryKey: ['in-transit-shipments'] }),
    queryClient.invalidateQueries({ queryKey: ['stock-reconciliations'] }),
    queryClient.invalidateQueries({ queryKey: ['stock-reservations'] }),
    queryClient.invalidateQueries({ queryKey: ['stock-reservation-detail'] }),
  ]);
}
