/**
 * Stock Ledger & Movements Audit Workbench
 * Shared canonical workbench rendered by both /inventory/movements and /stock-balance/ledger.
 */

import React, { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Download, Loader2, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import { useStockLedgerStore } from '../../stores/stock-ledger-store';
import {
  INVENTORY_LEDGER_KEYS,
  useExportInventoryLedgerCsvMutation,
  useInfiniteInventoryLedgerQuery,
  useInventoryLedgerSummaryQuery,
  useLedgerWarehousesQuery,
  type LedgerQueryFilter,
} from '../../queries/useInventoryLedger';
import { LedgerKPICards } from './LedgerKPICards';
import { LedgerFilterBar } from './LedgerFilterBar';
import { InventoryLedgerTable } from './InventoryLedgerTable';
import { MovementAuditDrawer } from './MovementAuditDrawer';
import { ManualStockAdjustmentModal } from './ManualStockAdjustmentModal';
import { HistoricalReconstructionDialog } from './HistoricalReconstructionDialog';
import { TransactionReversalDialog } from '../stock-transactions/TransactionReversalDialog';
import type { InventoryLedgerEntryDTO, StockStatus } from '../../types/stock-balance.types';

interface StockLedgerWorkbenchProps {
  /** Optional slot to render action buttons outside (or render built-in action toolbar if omitted) */
  renderToolbarActions?: (actionsNode: React.ReactNode) => React.ReactNode;
}

export function StockLedgerWorkbench({ renderToolbarActions }: StockLedgerWorkbenchProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { hasAnyPermission, hasPermission } = useAuthorization();

  const canViewCost = hasAnyPermission([
    'inventory.stock.view_cost',
    'transfers.cost.view',
    'inventory.audit.view',
  ]);
  const canExport = hasAnyPermission(['inventory.movements.export', 'inventory.audit.view']);
  const canCreateAdjustment = hasAnyPermission([
    'inventory.adjustments.create',
    'inventory.adjustments.approve',
  ]);
  const canReverse = hasPermission('inventory.adjustments.approve');

  const {
    search,
    warehouseId,
    category,
    transactionType,
    directionFilter,
    stockStatusFilter,
    transitView,
    fromDate,
    toDate,
    selectedEntryId,
    isAuditDrawerOpen,
    isHistoricalModalOpen,
    historicalTarget,
    isAdjustmentModalOpen,
    reversalTarget,
    setSearch,
    setWarehouseId,
    setCategory,
    setTransactionType,
    setDirectionFilter,
    setStockStatusFilter,
    setTransitView,
    setFromDate,
    setToDate,
    setSelectedEntryId,
    setAuditDrawerOpen,
    openHistoricalModal,
    setHistoricalModalOpen,
    setAdjustmentModalOpen,
    setReversalTarget,
    resetFilters,
  } = useStockLedgerStore();

  const filter = useMemo<LedgerQueryFilter>(
    () => ({
      search: search.trim() || undefined,
      warehouseId: warehouseId === 'ALL' ? undefined : warehouseId,
      category: category === 'ALL' ? undefined : category,
      transactionType: transactionType === 'ALL' ? undefined : transactionType,
      direction: directionFilter === 'ALL' ? undefined : directionFilter,
      stockStatus: stockStatusFilter === 'ALL' ? undefined : stockStatusFilter,
      transitView: transitView === 'ALL' ? undefined : transitView,
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      pageSize: 50,
    }),
    [
      search,
      warehouseId,
      category,
      transactionType,
      directionFilter,
      stockStatusFilter,
      transitView,
      fromDate,
      toDate,
    ]
  );

  const {
    data: pagesData,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useInfiniteInventoryLedgerQuery(filter);

  const { data: summary, isLoading: isSummaryLoading, refetch: refetchSummary } =
    useInventoryLedgerSummaryQuery(filter);

  const { data: warehouses = [] } = useLedgerWarehousesQuery();
  const exportMutation = useExportInventoryLedgerCsvMutation();

  const entries = useMemo<InventoryLedgerEntryDTO[]>(() => {
    if (!pagesData?.pages) return [];
    const seen = new Set<string>();
    const flat: InventoryLedgerEntryDTO[] = [];
    for (const page of pagesData.pages) {
      for (const row of page.data) {
        if (!seen.has(row.id)) {
          seen.add(row.id);
          flat.push(row);
        }
      }
    }
    return flat;
  }, [pagesData]);

  const handleRefresh = () => {
    refetch();
    refetchSummary();
  };

  const handleReconstructFromRow = (entry: InventoryLedgerEntryDTO) => {
    openHistoricalModal({
      inventoryItemId: entry.inventoryItemId,
      warehouseId: entry.warehouseId,
      locationId: entry.locationId,
      batchId: entry.batchId,
      stockStatus: entry.stockStatus as StockStatus,
      inventoryCode: entry.inventoryCode,
      itemName: entry.itemName,
      warehouseName: entry.warehouseName,
      locationCode: entry.locationCode,
      batchNumber: entry.batchNumber,
      timestamp: entry.transactionDate,
    });
  };

  const toolbarActions = (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isLoading}>
        <RefreshCw className={`h-4 w-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
        {t('common.refresh', 'Refresh')}
      </Button>

      {canExport && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => exportMutation.mutate(filter)}
          disabled={exportMutation.isPending}
        >
          {exportMutation.isPending ? (
            <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
          ) : (
            <Download className="h-4 w-4 mr-1.5" />
          )}
          {t('inventory.movementsPage.exportCsv', 'Export CSV')}
        </Button>
      )}

      {canCreateAdjustment && (
        <Button
          size="sm"
          onClick={() => setAdjustmentModalOpen(true)}
          className="bg-primary text-primary-foreground hover:bg-primary-hover font-semibold text-xs"
        >
          <SlidersHorizontal className="h-4 w-4 mr-1.5" />
          {t('inventory.movementsPage.newAdjustment', 'New Adjustment')}
        </Button>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {renderToolbarActions ? (
        renderToolbarActions(toolbarActions)
      ) : (
        <div className="flex justify-end">{toolbarActions}</div>
      )}

      {/* KPI Strip */}
      <LedgerKPICards
        summary={summary}
        isLoading={isSummaryLoading}
        canViewCost={canViewCost}
      />

      {/* Multi-Facet Filter Bar & Category Tabs */}
      <LedgerFilterBar
        search={search}
        warehouseId={warehouseId}
        category={category}
        transactionType={transactionType}
        directionFilter={directionFilter}
        stockStatusFilter={stockStatusFilter}
        transitView={transitView}
        fromDate={fromDate}
        toDate={toDate}
        warehouses={warehouses}
        onSearchChange={setSearch}
        onWarehouseChange={setWarehouseId}
        onCategoryChange={setCategory}
        onTransactionTypeChange={setTransactionType}
        onDirectionChange={setDirectionFilter}
        onStockStatusChange={setStockStatusFilter}
        onTransitViewChange={setTransitView}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        onResetFilters={resetFilters}
      />

      {/* Immutable Ledger Table */}
      <InventoryLedgerTable
        entries={entries}
        isLoading={isLoading}
        isFetchingMore={isFetchingNextPage}
        hasMore={Boolean(hasNextPage)}
        canViewCost={canViewCost}
        onLoadMore={() => fetchNextPage()}
        onReconstructAudit={handleReconstructFromRow}
        onSelectEntry={(entry) => setSelectedEntryId(entry.id)}
      />

      {/* Movement Audit Slide-Over Drawer */}
      <MovementAuditDrawer
        entryId={selectedEntryId}
        open={isAuditDrawerOpen}
        onOpenChange={setAuditDrawerOpen}
        canViewCost={canViewCost}
        canReversePermission={canReverse}
        onReconstruct={(target) => {
          setAuditDrawerOpen(false);
          openHistoricalModal(target);
        }}
        onRequestReversal={(target) => setReversalTarget(target)}
      />

      {/* Manual Stock Adjustment Modal */}
      {canCreateAdjustment && (
        <ManualStockAdjustmentModal
          open={isAdjustmentModalOpen}
          onOpenChange={setAdjustmentModalOpen}
          warehouses={warehouses}
          canViewCost={canViewCost}
        />
      )}

      {/* Compensatory Reversal Dialog */}
      <TransactionReversalDialog
        isOpen={Boolean(reversalTarget)}
        onClose={() => setReversalTarget(null)}
        targetTransaction={reversalTarget}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: INVENTORY_LEDGER_KEYS.all });
          queryClient.invalidateQueries({ queryKey: ['stock-balances'] });
          setAuditDrawerOpen(false);
        }}
      />

      {/* Point-in-Time Historical Balance Reconstruction Dialog */}
      <HistoricalReconstructionDialog
        open={isHistoricalModalOpen}
        onOpenChange={setHistoricalModalOpen}
        initialItem={historicalTarget}
      />
    </div>
  );
}
