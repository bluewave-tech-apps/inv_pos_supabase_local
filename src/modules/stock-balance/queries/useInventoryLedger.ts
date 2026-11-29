/**
 * TanStack Query Hooks for Stock Ledger & Movements Workbench
 * Feature: 007-stock-balance-engine & 011-inventory-transfers
 */

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import {
  exportInventoryLedgerCsvServerFn,
  getInventoryLedgerEntriesServerFn,
  getInventoryLedgerEntryDetailServerFn,
  getInventoryLedgerSummaryServerFn,
  listBatchesForItemServerFn,
} from '../api/inventory-ledger.server';
import {
  listWarehousesForStockServerFn,
  postManualStockAdjustmentServerFn,
} from '../api/stock-transactions.server';
import type { InventoryLedgerFilter } from '../types/stock-balance.types';
import type { ManualStockAdjustmentFormInput } from '../schemas/stock-posting.schema';

export type LedgerQueryFilter = Omit<InventoryLedgerFilter, 'cursor' | 'companyId'>;

export const INVENTORY_LEDGER_KEYS = {
  all: ['inventory-ledger'] as const,
  list: (filter: LedgerQueryFilter) => ['inventory-ledger', 'list', filter] as const,
  summary: (filter: LedgerQueryFilter) => ['inventory-ledger', 'summary', filter] as const,
  detail: (entryId: string | null) => ['inventory-ledger', 'detail', entryId] as const,
  warehouses: ['stock-warehouses-dropdown'] as const,
  itemBatches: (inventoryItemId: string) => ['inventory-item-batches', inventoryItemId] as const,
};

export function useInfiniteInventoryLedgerQuery(filter: LedgerQueryFilter) {
  return useInfiniteQuery({
    queryKey: INVENTORY_LEDGER_KEYS.list(filter),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      getInventoryLedgerEntriesServerFn({
        data: {
          ...filter,
          cursor: pageParam,
          pageSize: filter.pageSize ?? 50,
        },
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}

export function useInventoryLedgerSummaryQuery(filter: LedgerQueryFilter) {
  return useQuery({
    queryKey: INVENTORY_LEDGER_KEYS.summary(filter),
    queryFn: () =>
      getInventoryLedgerSummaryServerFn({
        data: {
          ...filter,
          pageSize: 50,
        },
      }),
  });
}

export function useInventoryLedgerEntryDetailQuery(entryId: string | null, enabled = true) {
  return useQuery({
    queryKey: INVENTORY_LEDGER_KEYS.detail(entryId),
    enabled: Boolean(entryId) && enabled,
    queryFn: () =>
      getInventoryLedgerEntryDetailServerFn({
        data: { entryId: entryId! },
      }),
  });
}

export function useLedgerWarehousesQuery() {
  return useQuery({
    queryKey: INVENTORY_LEDGER_KEYS.warehouses,
    queryFn: () => listWarehousesForStockServerFn({ data: { includeInactive: false } }),
    staleTime: 5 * 60 * 1000,
  });
}

export function useItemBatchesQuery(inventoryItemId: string) {
  return useQuery({
    queryKey: INVENTORY_LEDGER_KEYS.itemBatches(inventoryItemId),
    enabled: Boolean(inventoryItemId),
    queryFn: () => listBatchesForItemServerFn({ data: { inventoryItemId } }),
  });
}

export function usePostManualAdjustmentMutation() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return useMutation({
    mutationFn: (data: ManualStockAdjustmentFormInput) =>
      postManualStockAdjustmentServerFn({ data }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: INVENTORY_LEDGER_KEYS.all });
      queryClient.invalidateQueries({ queryKey: ['stock-balances'] });
      queryClient.invalidateQueries({ queryKey: ['inventory-transactions'] });
      toast.success(
        t('inventory.movementsPage.adjustmentSuccess', {
          defaultValue: 'Stock adjustment {{txNumber}} posted to ledger.',
          txNumber: res.transactionNumber,
        })
      );
    },
    onError: (err: Error) => {
      toast.error(err.message || t('inventory.movementsPage.adjustmentError', 'Failed to post adjustment'));
    },
  });
}

export function useExportInventoryLedgerCsvMutation() {
  const { t } = useTranslation();

  return useMutation({
    mutationFn: (filter: LedgerQueryFilter) =>
      exportInventoryLedgerCsvServerFn({
        data: {
          ...filter,
          pageSize: 50,
        },
      }),
    onSuccess: (res) => {
      const blob = new Blob([res.csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', res.filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success(
        t('inventory.movementsPage.exportSuccess', {
          defaultValue: 'Exported {{count}} ledger movements to CSV.',
          count: res.rowCount,
        })
      );
    },
    onError: (err: Error) => {
      toast.error(err.message || t('inventory.movementsPage.exportError', 'Failed to export CSV'));
    },
  });
}
