/**
 * Stock Balance Inline Filter Toolbar, Collapsible Advanced Filters & Active Chips
 * Feature: 007-stock-balance-engine (US11 / T074)
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  SlidersHorizontal,
  RotateCcw,
  X,
  Building2,
  Tags,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useStockBalancesStore } from '../../stores/stock-balances-store';
import {
  WarehouseCombobox,
  type WarehouseOptionDTO,
} from '../common/WarehouseCombobox';
import { WarehouseLocationCombobox } from '../common/WarehouseLocationCombobox';
import type { StockLevelFilter } from '../../types/stock-balance.types';

interface BranchOptionDTO {
  id: string;
  branchCode: string;
  name: string;
}

interface CategoryOptionDTO {
  id: string;
  code: string;
  name: string;
}

interface StockBalanceFilterDrawerProps {
  warehouses: WarehouseOptionDTO[];
  branches: BranchOptionDTO[];
  categories: CategoryOptionDTO[];
  searchValue: string;
  onSearchChange: (val: string) => void;
}

const STATUS_OPTIONS = [
  'ALL',
  'AVAILABLE',
  'IN_TRANSIT',
  'QUARANTINED',
  'DAMAGED',
  'EXPIRED',
  'BLOCKED',
] as const;

const STOCK_LEVEL_OPTIONS: StockLevelFilter[] = [
  'ALL',
  'IN_STOCK',
  'LOW_STOCK',
  'OUT_OF_STOCK',
];

export function StockBalanceFilterDrawer({
  warehouses,
  branches,
  categories,
  searchValue,
  onSearchChange,
}: StockBalanceFilterDrawerProps) {
  const { t } = useTranslation();
  const {
    branchId,
    setBranchId,
    warehouseId,
    setWarehouseId,
    locationId,
    setLocationId,
    categoryId,
    setCategoryId,
    stockStatus,
    setStockStatus,
    stockLevel,
    setStockLevel,
    includeInactiveWarehouses,
    setIncludeInactiveWarehouses,
    isAdvancedFiltersOpen,
    setAdvancedFiltersOpen,
    resetFilters,
  } = useStockBalancesStore();

  const statusLabels: Record<string, string> = {
    ALL: t('stockBalance.filters.allStatuses', 'All Statuses'),
    AVAILABLE: t('stockBalance.statuses.AVAILABLE', 'Available'),
    IN_TRANSIT: t('stockBalance.statuses.IN_TRANSIT', 'In Transit'),
    QUARANTINED: t('stockBalance.statuses.QUARANTINED', 'Quarantined'),
    DAMAGED: t('stockBalance.statuses.DAMAGED', 'Damaged'),
    EXPIRED: t('stockBalance.statuses.EXPIRED', 'Expired'),
    BLOCKED: t('stockBalance.statuses.BLOCKED', 'Blocked'),
  };

  const stockLevelLabels: Record<StockLevelFilter, string> = {
    ALL: t('stockBalance.filters.allLevels', 'All Stock Levels'),
    IN_STOCK: t('stockBalance.filters.onlyInStock', 'In Stock (> 0)'),
    LOW_STOCK: t('stockBalance.filters.onlyLowStock', 'Low Stock (≤ Reorder Point)'),
    OUT_OF_STOCK: t('stockBalance.filters.onlyOutOfStock', 'Out of Stock (= 0)'),
  };

  const selectedBranch = branches.find((b) => b.id === branchId);
  const selectedWarehouse = warehouses.find((w) => w.id === warehouseId);
  const selectedCategory = categories.find((c) => c.id === categoryId);

  const advancedFilterCount =
    (branchId !== 'ALL' ? 1 : 0) +
    (locationId !== 'ALL' ? 1 : 0) +
    (categoryId !== 'ALL' ? 1 : 0) +
    (includeInactiveWarehouses ? 1 : 0);

  const activeChips: Array<{ key: string; label: string; onClear: () => void }> = [];

  if (searchValue.trim()) {
    activeChips.push({
      key: 'search',
      label: `"${searchValue.trim()}"`,
      onClear: () => onSearchChange(''),
    });
  }
  if (warehouseId !== 'ALL') {
    activeChips.push({
      key: 'warehouse',
      label: `${t('stockBalance.filters.warehouseLabel', 'Warehouse')}: ${
        selectedWarehouse ? `${selectedWarehouse.name} (${selectedWarehouse.warehouseCode})` : warehouseId
      }`,
      onClear: () => setWarehouseId('ALL'),
    });
  }
  if (stockStatus !== 'ALL') {
    activeChips.push({
      key: 'status',
      label: `${t('stockBalance.filters.statusLabel', 'Status')}: ${statusLabels[stockStatus] || stockStatus}`,
      onClear: () => setStockStatus('ALL'),
    });
  }
  if (stockLevel !== 'ALL') {
    activeChips.push({
      key: 'stockLevel',
      label: `${t('stockBalance.filters.stockLevelLabel', 'Level')}: ${stockLevelLabels[stockLevel]}`,
      onClear: () => setStockLevel('ALL'),
    });
  }
  if (branchId !== 'ALL') {
    activeChips.push({
      key: 'branch',
      label: `${t('stockBalance.filters.branchLabel', 'Branch')}: ${
        selectedBranch ? selectedBranch.name : branchId
      }`,
      onClear: () => setBranchId('ALL'),
    });
  }
  if (locationId !== 'ALL') {
    activeChips.push({
      key: 'location',
      label: `${t('stockBalance.filters.locationLabel', 'Bin')}: #${locationId}`,
      onClear: () => setLocationId('ALL'),
    });
  }
  if (categoryId !== 'ALL') {
    activeChips.push({
      key: 'category',
      label: `${t('stockBalance.filters.categoryLabel', 'Category')}: ${
        selectedCategory ? selectedCategory.name : categoryId
      }`,
      onClear: () => setCategoryId('ALL'),
    });
  }
  if (includeInactiveWarehouses) {
    activeChips.push({
      key: 'inactive',
      label: t('stockBalance.filters.includeInactiveWarehouses', 'Include inactive warehouses'),
      onClear: () => setIncludeInactiveWarehouses(false),
    });
  }

  const handleResetAll = () => {
    onSearchChange('');
    resetFilters();
  };

  return (
    <div className="rounded-lg border bg-card p-3.5 space-y-3 shadow-xs">
      {/* Primary Always-Visible Filter Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
        {/* Search Input */}
        <div className="relative lg:col-span-4">
          <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            placeholder={t(
              'stockBalance.searchPlaceholder',
              'Search by SKU, item name, inventory code...'
            )}
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-8 pr-8 h-8 text-xs"
          />
          {searchValue && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-2 text-muted-foreground hover:text-foreground transition-colors"
              aria-label={t('stockBalance.grid.clearSearch', 'Clear search')}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Warehouse Searchable Combobox */}
        <div className="lg:col-span-3">
          <WarehouseCombobox
            value={warehouseId === 'ALL' ? '' : warehouseId}
            onChange={(val) => setWarehouseId(val || 'ALL')}
            warehouses={warehouses}
            allowClear
            clearLabel={
              includeInactiveWarehouses
                ? t('stockBalance.filters.allWarehouses', 'All Warehouses')
                : t('stockBalance.filters.allActiveWarehouses', 'All Active Warehouses')
            }
            placeholder={
              includeInactiveWarehouses
                ? t('stockBalance.filters.allWarehouses', 'All Warehouses')
                : t('stockBalance.filters.allActiveWarehouses', 'All Active Warehouses')
            }
            searchPlaceholder={t(
              'stockBalance.filters.warehousePlaceholder',
              'Select warehouse facility...'
            )}
          />
        </div>

        {/* Inventory Status Select */}
        <div className="lg:col-span-2">
          <Select value={stockStatus} onValueChange={setStockStatus}>
            <SelectTrigger aria-label={t('stockBalance.filters.statusLabel', 'Inventory Status')}>
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <ShieldCheck className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span className="truncate">{statusLabels[stockStatus] || stockStatus}</span>
              </div>
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((status) => (
                <SelectItem key={status} value={status}>
                  {statusLabels[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Stock Level Select */}
        <div className="lg:col-span-2">
          <Select
            value={stockLevel}
            onValueChange={(val) => setStockLevel(val as StockLevelFilter)}
          >
            <SelectTrigger aria-label={t('stockBalance.filters.stockLevelLabel', 'Stock Level')}>
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <Layers className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span className="truncate">{stockLevelLabels[stockLevel]}</span>
              </div>
            </SelectTrigger>
            <SelectContent>
              {STOCK_LEVEL_OPTIONS.map((lvl) => (
                <SelectItem key={lvl} value={lvl}>
                  {stockLevelLabels[lvl]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Advanced Toggle & Reset */}
        <div className="flex items-center justify-end gap-1.5 lg:col-span-1">
          <Button
            type="button"
            variant={isAdvancedFiltersOpen || advancedFilterCount > 0 ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setAdvancedFiltersOpen(!isAdvancedFiltersOpen)}
            className={cn(
              'h-8 px-2.5 text-xs gap-1.5 w-full sm:w-auto',
              advancedFilterCount > 0 && 'border-primary/40 text-primary'
            )}
            title={t('stockBalance.filters.advancedFilters', 'More Filters')}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span className="lg:hidden xl:inline truncate">
              {t('stockBalance.filters.advancedFilters', 'More')}
            </span>
            {advancedFilterCount > 0 && (
              <Badge
                variant="default"
                className="h-4 min-w-4 px-1 text-[10px] leading-none rounded-full"
              >
                {advancedFilterCount}
              </Badge>
            )}
          </Button>
        </div>
      </div>

      {/* Collapsible Advanced Filters */}
      <AnimatePresence initial={false}>
        {isAdvancedFiltersOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="pt-3 border-t border-border/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              {/* Branch Select */}
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Building2 className="w-3 h-3" />
                  {t('stockBalance.filters.branchLabel', 'Branch')}
                </Label>
                <Select value={branchId} onValueChange={setBranchId}>
                  <SelectTrigger>
                    <span className="truncate">
                      {selectedBranch
                        ? `${selectedBranch.name} (${selectedBranch.branchCode})`
                        : t('stockBalance.filters.allBranches', 'All Branches')}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">
                      {t('stockBalance.filters.allBranches', 'All Branches')}
                    </SelectItem>
                    {branches.map((br) => (
                      <SelectItem key={br.id} value={br.id}>
                        {br.name} ({br.branchCode})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Bin Location Combobox */}
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  {t('stockBalance.filters.locationLabel', 'Bin Location')}
                </Label>
                <WarehouseLocationCombobox
                  value={locationId === 'ALL' ? '' : locationId}
                  onChange={(val) => setLocationId(val || 'ALL')}
                  warehouseId={warehouseId === 'ALL' ? undefined : warehouseId}
                  placeholder={t('stockBalance.filters.allLocations', 'All Bin Locations')}
                />
              </div>

              {/* Product Category Select */}
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Tags className="w-3 h-3" />
                  {t('stockBalance.filters.categoryLabel', 'Category')}
                </Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger>
                    <span className="truncate">
                      {selectedCategory
                        ? selectedCategory.name
                        : t('stockBalance.filters.allCategories', 'All Categories')}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">
                      {t('stockBalance.filters.allCategories', 'All Categories')}
                    </SelectItem>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Include Inactive Warehouses Toggle */}
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-md border bg-muted/20 h-8">
                <span
                  className="text-xs font-medium truncate"
                  title={t(
                    'stockBalance.filters.includeInactiveHint',
                    'Show DRAFT, INACTIVE, and CLOSED warehouses'
                  )}
                >
                  {t(
                    'stockBalance.filters.includeInactiveWarehouses',
                    'Include inactive warehouses'
                  )}
                </span>
                <Switch
                  checked={includeInactiveWarehouses}
                  onCheckedChange={setIncludeInactiveWarehouses}
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active Filter Chips Bar */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/50">
          {activeChips.map((chip) => (
            <Badge
              key={chip.key}
              variant="secondary"
              className="h-6 ps-2 pe-1 text-[11px] font-normal gap-1 bg-primary/10 text-foreground border border-primary/20"
            >
              <span className="truncate max-w-[220px]">{chip.label}</span>
              <button
                type="button"
                onClick={chip.onClear}
                className="rounded-full p-0.5 hover:bg-primary/20 transition-colors"
                aria-label={t('stockBalance.inTransit.chips.clearFilter', {
                  label: chip.label,
                })}
              >
                <X className="w-3 h-3" />
              </button>
            </Badge>
          ))}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetAll}
            className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground gap-1"
          >
            <RotateCcw className="w-3 h-3" />
            {t('stockBalance.filters.clearAll', 'Clear all')}
          </Button>
        </div>
      )}
    </div>
  );
}
