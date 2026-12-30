/**
 * In-Transit Shipments Filter Bar & Active Filter Chips
 * Feature: 007-stock-balance-engine & 011-inventory-transfers
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Search, X, RotateCcw } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { WarehouseCombobox } from '../common/WarehouseCombobox';
import type {
  InTransitSourceType,
  InTransitStatusView,
} from '../../types/stock-balance.types';

interface BranchOption {
  id: string;
  name: string;
  branchCode: string;
}

interface WarehouseOption {
  id: string;
  name: string;
  warehouseCode: string;
}

interface InTransitFilterBarProps {
  search: string;
  onSearchChange: (val: string) => void;
  branchId: string;
  onBranchChange: (val: string) => void;
  originWarehouseId: string;
  onOriginWarehouseChange: (val: string) => void;
  destinationWarehouseId: string;
  onDestinationWarehouseChange: (val: string) => void;
  statusView: InTransitStatusView;
  onStatusViewChange: (val: InTransitStatusView) => void;
  sourceType: InTransitSourceType | 'ALL';
  onSourceTypeChange: (val: InTransitSourceType | 'ALL') => void;
  branches: BranchOption[];
  warehouses: WarehouseOption[];
  onResetAll: () => void;
}

export function InTransitFilterBar({
  search,
  onSearchChange,
  branchId,
  onBranchChange,
  originWarehouseId,
  onOriginWarehouseChange,
  destinationWarehouseId,
  onDestinationWarehouseChange,
  statusView,
  onStatusViewChange,
  sourceType,
  onSourceTypeChange,
  branches,
  warehouses,
  onResetAll,
}: InTransitFilterBarProps) {
  const { t } = useTranslation();

  const originWh = warehouses.find((w) => w.id === originWarehouseId);
  const destWh = warehouses.find((w) => w.id === destinationWarehouseId);
  const activeBranch = branches.find((b) => b.id === branchId);

  const hasFilters =
    Boolean(search.trim()) ||
    branchId !== 'ALL' ||
    Boolean(originWarehouseId) ||
    Boolean(destinationWarehouseId) ||
    statusView !== 'ACTIVE' ||
    sourceType !== 'ALL';

  return (
    <div className="space-y-3 rounded-lg border bg-card p-3.5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
        {/* Search */}
        <div className="relative md:col-span-3">
          <Search className="absolute start-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t(
              'stockBalance.inTransit.filters.searchPlaceholder',
              'Search TD-#, TRF-#, item, SKU, warehouse...'
            )}
            className="h-9 ps-8 pe-8 text-xs"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute end-2.5 top-2.5 text-muted-foreground hover:text-foreground"
              aria-label={t('stockBalance.comboboxes.clearSearch', 'Clear search')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Branch */}
        <div className="md:col-span-2">
          <Select value={branchId} onValueChange={onBranchChange}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue
                placeholder={t('stockBalance.filters.allBranches', 'All Branches')}
              />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">
                {t('stockBalance.filters.allBranches', 'All Branches')}
              </SelectItem>
              {branches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Origin Warehouse */}
        <div className="md:col-span-2">
          <WarehouseCombobox
            value={originWarehouseId}
            onChange={onOriginWarehouseChange}
            warehouses={warehouses}
            placeholder={t(
              'stockBalance.inTransit.filters.originWarehouse',
              'Origin Warehouse...'
            )}
            allowClear
          />
        </div>

        {/* Destination Warehouse */}
        <div className="md:col-span-2">
          <WarehouseCombobox
            value={destinationWarehouseId}
            onChange={onDestinationWarehouseChange}
            warehouses={warehouses}
            placeholder={t(
              'stockBalance.inTransit.filters.destinationWarehouse',
              'Destination Warehouse...'
            )}
            allowClear
          />
        </div>

        {/* Status View */}
        <div className="md:col-span-2">
          <Select
            value={statusView}
            onValueChange={(v) => onStatusViewChange(v as InTransitStatusView)}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ACTIVE">
                {t('stockBalance.inTransit.views.ACTIVE', 'Active In-Transit')}
              </SelectItem>
              <SelectItem value="PENDING">
                {t('stockBalance.inTransit.views.PENDING', 'Pending Receipt')}
              </SelectItem>
              <SelectItem value="PARTIAL">
                {t('stockBalance.inTransit.views.PARTIAL', 'Partially Received')}
              </SelectItem>
              <SelectItem value="OVERDUE">
                {t('stockBalance.inTransit.views.OVERDUE', 'Overdue (SLA)')}
              </SelectItem>
              <SelectItem value="SETTLED">
                {t('stockBalance.inTransit.views.SETTLED', 'Settled / History')}
              </SelectItem>
              <SelectItem value="ALL">
                {t('stockBalance.inTransit.views.ALL', 'All Shipments')}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Source Type */}
        <div className="md:col-span-1">
          <Select
            value={sourceType}
            onValueChange={(v) => onSourceTypeChange(v as InTransitSourceType | 'ALL')}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">
                {t('stockBalance.inTransit.sources.ALL', 'All')}
              </SelectItem>
              <SelectItem value="STANDALONE_DISPATCH">
                {t('stockBalance.inTransit.sources.STANDALONE', 'Quick (TD)')}
              </SelectItem>
              <SelectItem value="FORMAL_TRANSFER">
                {t('stockBalance.inTransit.sources.FORMAL', 'Formal (TRF)')}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Active Filter Chips */}
      {hasFilters && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/50">
          {statusView !== 'ACTIVE' && (
            <Badge variant="secondary" className="gap-1 text-[11px] font-normal">
              <span>
                {t('stockBalance.inTransit.chips.view', {
                  value: t(`stockBalance.inTransit.views.${statusView}`, statusView),
                })}
              </span>
              <button
                type="button"
                onClick={() => onStatusViewChange('ACTIVE')}
                className="hover:text-foreground"
                aria-label={t('stockBalance.inTransit.chips.clearFilter', {
                  label: t(`stockBalance.inTransit.views.${statusView}`, statusView),
                })}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          {activeBranch && (
            <Badge variant="secondary" className="gap-1 text-[11px] font-normal">
              <span>
                {t('stockBalance.inTransit.chips.branch', { value: activeBranch.name })}
              </span>
              <button
                type="button"
                onClick={() => onBranchChange('ALL')}
                className="hover:text-foreground"
                aria-label={t('stockBalance.inTransit.chips.clearFilter', {
                  label: activeBranch.name,
                })}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          {originWh && (
            <Badge variant="secondary" className="gap-1 text-[11px] font-normal">
              <span>
                {t('stockBalance.inTransit.chips.origin', { value: originWh.name })}
              </span>
              <button
                type="button"
                onClick={() => onOriginWarehouseChange('')}
                className="hover:text-foreground"
                aria-label={t('stockBalance.inTransit.chips.clearFilter', {
                  label: originWh.name,
                })}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          {destWh && (
            <Badge variant="secondary" className="gap-1 text-[11px] font-normal">
              <span>
                {t('stockBalance.inTransit.chips.destination', { value: destWh.name })}
              </span>
              <button
                type="button"
                onClick={() => onDestinationWarehouseChange('')}
                className="hover:text-foreground"
                aria-label={t('stockBalance.inTransit.chips.clearFilter', {
                  label: destWh.name,
                })}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          {sourceType !== 'ALL' && (
            <Badge variant="secondary" className="gap-1 text-[11px] font-normal">
              <span>
                {t('stockBalance.inTransit.chips.source', {
                  value:
                    sourceType === 'STANDALONE_DISPATCH'
                      ? t('stockBalance.inTransit.sources.STANDALONE', 'Quick (TD)')
                      : t('stockBalance.inTransit.sources.FORMAL', 'Formal (TRF)'),
                })}
              </span>
              <button
                type="button"
                onClick={() => onSourceTypeChange('ALL')}
                className="hover:text-foreground"
                aria-label={t('stockBalance.inTransit.chips.clearFilter', {
                  label: sourceType,
                })}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          {search.trim() && (
            <Badge variant="secondary" className="gap-1 text-[11px] font-normal">
              <span>
                {t('stockBalance.inTransit.chips.search', { value: search.trim() })}
              </span>
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="hover:text-foreground"
                aria-label={t('stockBalance.inTransit.chips.clearFilter', {
                  label: search.trim(),
                })}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onResetAll}
            className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-3 w-3 me-1" />
            {t('stockBalance.filters.clearAll', 'Clear all')}
          </Button>
        </div>
      )}
    </div>
  );
}
