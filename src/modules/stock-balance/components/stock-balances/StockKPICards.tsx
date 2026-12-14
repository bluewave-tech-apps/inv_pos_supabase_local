/**
 * Stock Dashboard KPI Cards Component
 * Feature: 007-stock-balance-engine (US11 / T073)
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocaleNumber } from '@/lib/i18n/format';
import {
  Boxes,
  PackageCheck,
  Bookmark,
  Truck,
  ShieldAlert,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { StockKPISummary, StockLevelFilter } from '../../types/stock-balance.types';

interface StockKPICardsProps {
  kpi?: StockKPISummary;
  isLoading?: boolean;
  activeStatus?: string | 'ALL';
  activeStockLevel?: StockLevelFilter;
  onSelectStatus?: (status: string | 'ALL') => void;
  onSelectStockLevel?: (level: StockLevelFilter) => void;
}

export function StockKPICards({
  kpi,
  isLoading,
  activeStatus = 'ALL',
  activeStockLevel = 'ALL',
  onSelectStatus,
  onSelectStockLevel,
}: StockKPICardsProps) {
  const { t, i18n } = useTranslation();

  if (isLoading || !kpi) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-24 rounded-lg border bg-muted/30 animate-pulse" />
        ))}
      </div>
    );
  }

  const formatQty = (val: string | number) => {
    const num = typeof val === 'string' ? parseFloat(val) : val;
    return Number.isNaN(num)
      ? formatLocaleNumber(0, i18n.language)
      : formatLocaleNumber(num, i18n.language, {
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        });
  };

  const quarantineDamagedTotal =
    parseFloat(kpi.quarantinedQuantity || '0') + parseFloat(kpi.damagedQuantity || '0');

  const isQuarantineActive = activeStatus === 'QUARANTINED' || activeStatus === 'DAMAGED';

  const handleToggleStatus = (status: string) => {
    if (!onSelectStatus) return;
    onSelectStatus(activeStatus === status ? 'ALL' : status);
  };

  const handleToggleStockLevel = (level: StockLevelFilter) => {
    if (!onSelectStockLevel) return;
    onSelectStockLevel(activeStockLevel === level ? 'ALL' : level);
  };

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {/* 1. Items Tracked + Low / Out of Stock Alert Micro-Badges */}
      <div
        className={cn(
          'rounded-lg border bg-card p-3 shadow-xs flex flex-col justify-between transition-all',
          (activeStockLevel === 'LOW_STOCK' || activeStockLevel === 'OUT_OF_STOCK') &&
            'ring-2 ring-amber-500/60 border-amber-500/40'
        )}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-xs font-medium text-muted-foreground truncate">
            {t('stockBalance.kpi.itemsTracked', 'Items Tracked')}
          </span>
          <div className="p-1.5 rounded-md bg-primary/10 shrink-0">
            <Boxes className="w-3.5 h-3.5 text-primary" />
          </div>
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2 flex-wrap">
          <span className="font-mono font-bold text-lg text-foreground tracking-tight">
            {formatLocaleNumber(kpi.totalItemsTracked, i18n.language)}
          </span>
          {(kpi.lowStockCount > 0 || kpi.outOfStockCount > 0) && (
            <div className="flex items-center gap-1 flex-wrap">
              {kpi.lowStockCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleToggleStockLevel('LOW_STOCK')}
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors',
                    activeStockLevel === 'LOW_STOCK'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25'
                  )}
                  title={t('stockBalance.kpi.clickToFilter', 'Click to filter')}
                >
                  <AlertTriangle className="w-2.5 h-2.5" />
                  <span>
                    {t('stockBalance.kpi.lowStockAlerts', {
                      defaultValue: '{{count}} Low Stock',
                      count: formatLocaleNumber(kpi.lowStockCount, i18n.language),
                    })}
                  </span>
                </button>
              )}
              {kpi.outOfStockCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleToggleStockLevel('OUT_OF_STOCK')}
                  className={cn(
                    'inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors',
                    activeStockLevel === 'OUT_OF_STOCK'
                      ? 'bg-rose-500 text-white'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25'
                  )}
                  title={t('stockBalance.kpi.clickToFilter', 'Click to filter')}
                >
                  {t('stockBalance.kpi.outOfStockAlerts', {
                    defaultValue: '{{count}} Out of Stock',
                    count: formatLocaleNumber(kpi.outOfStockCount, i18n.language),
                  })}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. Physical On Hand */}
      <button
        type="button"
        onClick={() => {
          onSelectStatus?.('ALL');
          onSelectStockLevel?.('ALL');
        }}
        className={cn(
          'rounded-lg border bg-card p-3 shadow-xs flex flex-col justify-between text-start transition-all hover:border-blue-500/40',
          activeStatus === 'ALL' && activeStockLevel === 'ALL' && 'hover:bg-muted/20'
        )}
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-medium text-muted-foreground truncate">
            {t('stockBalance.kpi.physicalOnHand', 'Physical On Hand')}
          </span>
          <div className="p-1.5 rounded-md bg-blue-50 dark:bg-blue-950/40 shrink-0">
            <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          </div>
        </div>
        <div className="mt-2 font-mono font-bold text-lg text-foreground tracking-tight">
          {formatQty(kpi.totalQuantityOnHand)}
        </div>
      </button>

      {/* 3. Sellable Available */}
      <button
        type="button"
        onClick={() => handleToggleStatus('AVAILABLE')}
        className={cn(
          'rounded-lg border bg-card p-3 shadow-xs flex flex-col justify-between text-start transition-all hover:border-emerald-500/40',
          activeStatus === 'AVAILABLE' && 'ring-2 ring-emerald-500/60 border-emerald-500/50'
        )}
        title={t('stockBalance.kpi.clickToFilter', 'Click to filter')}
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-medium text-muted-foreground truncate">
            {t('stockBalance.kpi.sellableAvailable', 'Sellable Available')}
          </span>
          <div className="p-1.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 shrink-0">
            <PackageCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
        </div>
        <div className="mt-2 font-mono font-bold text-lg text-foreground tracking-tight">
          {formatQty(kpi.totalQuantityAvailable)}
        </div>
      </button>

      {/* 4. Allocated / Reserved */}
      <div className="rounded-lg border bg-card p-3 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground truncate">
            {t('stockBalance.kpi.allocatedReserved', 'Allocated / Reserved')}
          </span>
          <div className="p-1.5 rounded-md bg-amber-50 dark:bg-amber-950/40 shrink-0">
            <Bookmark className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
        </div>
        <div className="mt-2 font-mono font-bold text-lg text-foreground tracking-tight">
          {formatQty(kpi.totalQuantityReserved)}
        </div>
      </div>

      {/* 5. In Transit */}
      <button
        type="button"
        onClick={() => handleToggleStatus('IN_TRANSIT')}
        className={cn(
          'rounded-lg border bg-card p-3 shadow-xs flex flex-col justify-between text-start transition-all hover:border-indigo-500/40',
          activeStatus === 'IN_TRANSIT' && 'ring-2 ring-indigo-500/60 border-indigo-500/50'
        )}
        title={t('stockBalance.kpi.clickToFilter', 'Click to filter')}
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-medium text-muted-foreground truncate">
            {t('stockBalance.kpi.inTransit', 'In Transit')}
          </span>
          <div className="p-1.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 shrink-0">
            <Truck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          </div>
        </div>
        <div className="mt-2 font-mono font-bold text-lg text-foreground tracking-tight">
          {formatQty(kpi.inTransitQuantity)}
        </div>
      </button>

      {/* 6. Quarantine / Damaged */}
      <button
        type="button"
        onClick={() =>
          onSelectStatus?.(
            activeStatus === 'QUARANTINED' || activeStatus === 'DAMAGED' ? 'ALL' : 'QUARANTINED'
          )
        }
        className={cn(
          'rounded-lg border bg-card p-3 shadow-xs flex flex-col justify-between text-start transition-all hover:border-rose-500/40',
          isQuarantineActive && 'ring-2 ring-rose-500/60 border-rose-500/50'
        )}
        title={t('stockBalance.kpi.clickToFilter', 'Click to filter')}
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-medium text-muted-foreground truncate">
            {t('stockBalance.kpi.quarantineDamaged', 'Quarantine / Damaged')}
          </span>
          <div className="p-1.5 rounded-md bg-rose-50 dark:bg-rose-950/40 shrink-0">
            <ShieldAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          </div>
        </div>
        <div className="mt-2 font-mono font-bold text-lg text-foreground tracking-tight">
          {formatQty(quarantineDamagedTotal)}
        </div>
      </button>
    </div>
  );
}
