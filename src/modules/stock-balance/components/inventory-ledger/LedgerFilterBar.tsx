/**
 * Stock Ledger & Movements Multi-Facet Filter Bar
 * Includes Movement Category Tabs, Virtual Transit Toggle, Facility Filter & Search.
 */

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RotateCcw, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type {
  InventoryTransactionType,
  MovementCategory,
  StockStatus,
  TransitViewFilter,
} from '../../types/stock-balance.types';

interface WarehouseOption {
  id: string;
  name: string;
  warehouseCode: string;
}

interface LedgerFilterBarProps {
  search: string;
  warehouseId: string | 'ALL';
  category: MovementCategory;
  transactionType: InventoryTransactionType | 'ALL';
  directionFilter: 'ALL' | 'IN' | 'OUT';
  stockStatusFilter: StockStatus | 'ALL';
  transitView: TransitViewFilter;
  fromDate: string;
  toDate: string;
  warehouses: WarehouseOption[];
  onSearchChange: (value: string) => void;
  onWarehouseChange: (value: string | 'ALL') => void;
  onCategoryChange: (value: MovementCategory) => void;
  onTransactionTypeChange: (value: InventoryTransactionType | 'ALL') => void;
  onDirectionChange: (value: 'ALL' | 'IN' | 'OUT') => void;
  onStockStatusChange: (value: StockStatus | 'ALL') => void;
  onTransitViewChange: (value: TransitViewFilter) => void;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onResetFilters: () => void;
}

const TRANSACTION_TYPE_OPTIONS: Array<{ value: InventoryTransactionType; labelKey: string; fallback: string }> = [
  { value: 'OPENING_BALANCE', labelKey: 'inventory.movementsPage.types.OPENING_BALANCE', fallback: 'Opening Balance' },
  { value: 'PURCHASE_RECEIPT', labelKey: 'inventory.movementsPage.types.PURCHASE_RECEIPT', fallback: 'Purchase Receipt' },
  { value: 'SALES_ISSUE', labelKey: 'inventory.movementsPage.types.SALES_ISSUE', fallback: 'Sales Issue' },
  { value: 'SALES_RETURN', labelKey: 'inventory.movementsPage.types.SALES_RETURN', fallback: 'Sales Return' },
  { value: 'PURCHASE_RETURN', labelKey: 'inventory.movementsPage.types.PURCHASE_RETURN', fallback: 'Purchase Return' },
  { value: 'TRANSFER_DISPATCH', labelKey: 'inventory.movementsPage.types.TRANSFER_DISPATCH', fallback: 'Transfer Dispatch' },
  { value: 'TRANSFER_RECEIPT', labelKey: 'inventory.movementsPage.types.TRANSFER_RECEIPT', fallback: 'Transfer Receipt' },
  { value: 'STATUS_TRANSFER', labelKey: 'inventory.movementsPage.types.STATUS_TRANSFER', fallback: 'Status Transfer' },
  { value: 'STOCK_ADJUSTMENT', labelKey: 'inventory.movementsPage.types.STOCK_ADJUSTMENT', fallback: 'Stock Adjustment' },
  { value: 'STOCK_RECONCILIATION', labelKey: 'inventory.movementsPage.types.STOCK_RECONCILIATION', fallback: 'Stock Reconciliation' },
  { value: 'INVENTORY_REVERSAL', labelKey: 'inventory.movementsPage.types.INVENTORY_REVERSAL', fallback: 'Inventory Reversal' },
];

export function LedgerFilterBar({
  search,
  warehouseId,
  category,
  transactionType,
  directionFilter,
  stockStatusFilter,
  transitView,
  fromDate,
  toDate,
  warehouses,
  onSearchChange,
  onWarehouseChange,
  onCategoryChange,
  onTransactionTypeChange,
  onDirectionChange,
  onStockStatusChange,
  onTransitViewChange,
  onFromDateChange,
  onToDateChange,
  onResetFilters,
}: LedgerFilterBarProps) {
  const { t } = useTranslation();
  const [localSearch, setLocalSearch] = useState(search);

  useEffect(() => {
    setLocalSearch(search);
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (localSearch !== search) {
        onSearchChange(localSearch);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [localSearch, search, onSearchChange]);

  const hasActiveFilters =
    Boolean(search) ||
    warehouseId !== 'ALL' ||
    category !== 'ALL' ||
    transactionType !== 'ALL' ||
    directionFilter !== 'ALL' ||
    stockStatusFilter !== 'ALL' ||
    transitView !== 'ALL' ||
    Boolean(fromDate) ||
    Boolean(toDate);

  return (
    <div className="rounded-lg border bg-card p-3.5 space-y-3">
      {/* Row 1: Category Quick Tabs & Transit View Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <Tabs
          value={category}
          onValueChange={(val) => onCategoryChange(val as MovementCategory)}
          className="w-full lg:w-auto overflow-x-auto"
        >
          <TabsList className="h-8 flex-nowrap">
            <TabsTrigger value="ALL" className="text-xs px-2.5 h-7">
              {t('inventory.movementsPage.categories.ALL', 'All Movements')}
            </TabsTrigger>
            <TabsTrigger value="RECEIPTS" className="text-xs px-2.5 h-7">
              {t('inventory.movementsPage.categories.RECEIPTS', 'Receipts & Returns')}
            </TabsTrigger>
            <TabsTrigger value="SALES_OUTBOUND" className="text-xs px-2.5 h-7">
              {t('inventory.movementsPage.categories.SALES_OUTBOUND', 'Sales & Outbound')}
            </TabsTrigger>
            <TabsTrigger value="TRANSFERS" className="text-xs px-2.5 h-7">
              {t('inventory.movementsPage.categories.TRANSFERS', 'Transfers')}
            </TabsTrigger>
            <TabsTrigger value="ADJUSTMENTS_COUNTS" className="text-xs px-2.5 h-7">
              {t('inventory.movementsPage.categories.ADJUSTMENTS_COUNTS', 'Adjustments & Counts')}
            </TabsTrigger>
            <TabsTrigger value="REVERSALS" className="text-xs px-2.5 h-7">
              {t('inventory.movementsPage.categories.REVERSALS', 'Reversals')}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {/* Virtual Transit Filter Toggle */}
        <div className="inline-flex items-center rounded-md border bg-muted/40 p-0.5 self-start lg:self-auto">
          {(['ALL', 'PHYSICAL_ONLY', 'TRANSIT_ONLY'] as TransitViewFilter[]).map((opt) => {
            const active = transitView === opt;
            const label =
              opt === 'ALL'
                ? t('inventory.movementsPage.transitView.ALL', 'All Warehouses')
                : opt === 'PHYSICAL_ONLY'
                  ? t('inventory.movementsPage.transitView.PHYSICAL_ONLY', 'Physical Only')
                  : t('inventory.movementsPage.transitView.TRANSIT_ONLY', 'Virtual Transit Only');
            return (
              <button
                key={opt}
                type="button"
                onClick={() => onTransitViewChange(opt)}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 2: Multi-Facet Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
        {/* Search */}
        <div className="relative lg:col-span-3">
          <Search className="absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={t(
              'inventory.movementsPage.filters.searchPlaceholder',
              'Search Tx #, SKU, item, batch, ref...'
            )}
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearchChange(localSearch)}
            className="ps-8 pe-7 h-9 text-xs"
          />
          {localSearch && (
            <button
              type="button"
              onClick={() => {
                setLocalSearch('');
                onSearchChange('');
              }}
              className="absolute end-2 top-2.5 text-muted-foreground hover:text-foreground"
              aria-label={t('stockBalance.comboboxes.clearSearch', 'Clear search')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Warehouse */}
        <select
          className="h-9 px-2.5 rounded-md border text-xs bg-background lg:col-span-2"
          value={warehouseId}
          onChange={(e) => onWarehouseChange(e.target.value)}
          aria-label={t('inventory.movementsPage.filters.warehouse', 'Warehouse')}
        >
          <option value="ALL">
            {t('inventory.movementsPage.filters.allWarehouses', 'All Warehouses')}
          </option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ({w.warehouseCode})
            </option>
          ))}
        </select>

        {/* Transaction Type */}
        <select
          className="h-9 px-2.5 rounded-md border text-xs bg-background lg:col-span-2"
          value={transactionType}
          onChange={(e) =>
            onTransactionTypeChange(e.target.value as InventoryTransactionType | 'ALL')
          }
          aria-label={t('inventory.movementsPage.filters.transactionType', 'Transaction Type')}
        >
          <option value="ALL">
            {t('inventory.movementsPage.filters.allTypes', 'All Movement Types')}
          </option>
          {TRANSACTION_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {t(opt.labelKey, opt.fallback)}
            </option>
          ))}
        </select>

        {/* Direction */}
        <select
          className="h-9 px-2.5 rounded-md border text-xs bg-background lg:col-span-1"
          value={directionFilter}
          onChange={(e) => onDirectionChange(e.target.value as 'ALL' | 'IN' | 'OUT')}
          aria-label={t('inventory.movementsPage.filters.direction', 'Direction')}
        >
          <option value="ALL">{t('inventory.movementsPage.filters.allDirections', 'All Dir')}</option>
          <option value="IN">{t('inventory.movementsPage.filters.inbound', 'IN (+)')}</option>
          <option value="OUT">{t('inventory.movementsPage.filters.outbound', 'OUT (-)')}</option>
        </select>

        {/* Stock Status */}
        <select
          className="h-9 px-2.5 rounded-md border text-xs bg-background lg:col-span-1"
          value={stockStatusFilter}
          onChange={(e) => onStockStatusChange(e.target.value as StockStatus | 'ALL')}
          aria-label={t('inventory.movementsPage.filters.stockStatus', 'Stock Status')}
        >
          <option value="ALL">{t('stockBalance.ledger.allStatuses', 'All Statuses')}</option>
          <option value="AVAILABLE">{t('stockBalance.statuses.AVAILABLE', 'Available')}</option>
          <option value="IN_TRANSIT">{t('stockBalance.statuses.IN_TRANSIT', 'In Transit')}</option>
          <option value="QUARANTINED">{t('stockBalance.statuses.QUARANTINED', 'Quarantined')}</option>
          <option value="DAMAGED">{t('stockBalance.statuses.DAMAGED', 'Damaged')}</option>
          <option value="EXPIRED">{t('stockBalance.statuses.EXPIRED', 'Expired')}</option>
          <option value="BLOCKED">{t('stockBalance.statuses.BLOCKED', 'Blocked')}</option>
        </select>

        {/* Date Range + Reset */}
        <div className="flex items-center gap-1.5 sm:col-span-2 lg:col-span-3">
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => onFromDateChange(e.target.value)}
            title={t('inventory.movementsPage.filters.fromDate', 'From Date')}
            className="h-9 text-xs"
          />
          <Input
            type="date"
            value={toDate}
            onChange={(e) => onToDateChange(e.target.value)}
            title={t('inventory.movementsPage.filters.toDate', 'To Date')}
            className="h-9 text-xs"
          />
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onResetFilters}
              title={t('inventory.movementsPage.filters.reset', 'Reset Filters')}
              className="h-9 w-9 shrink-0"
            >
              <RotateCcw className="h-4 w-4 text-amber-500" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
