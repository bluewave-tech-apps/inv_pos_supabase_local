/**
 * Interactive In-Transit Shipments KPI Cards
 * Feature: 007-stock-balance-engine & 011-inventory-transfers
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Truck, Boxes, AlertTriangle, PackageOpen, CheckCircle2 } from 'lucide-react';
import { formatLocaleNumber } from '@/lib/i18n/format';
import { cn } from '@/lib/utils';
import type {
  InTransitKPISummary,
  InTransitStatusView,
} from '../../types/stock-balance.types';

interface InTransitKPICardsProps {
  kpi?: InTransitKPISummary;
  isLoading?: boolean;
  activeView: InTransitStatusView;
  onSelectView: (view: InTransitStatusView) => void;
}

export function InTransitKPICards({
  kpi,
  isLoading,
  activeView,
  onSelectView,
}: InTransitKPICardsProps) {
  const { t, i18n } = useTranslation();

  if (isLoading || !kpi) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {Array.from({ length: 5 }).map((_, i) => (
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

  const toggleView = (view: InTransitStatusView) => {
    onSelectView(activeView === view ? 'ACTIVE' : view);
  };

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {/* 1. Active Shipments */}
      <button
        type="button"
        onClick={() => onSelectView('ACTIVE')}
        className={cn(
          'rounded-lg border bg-card p-3 shadow-xs flex flex-col justify-between text-left transition-all hover:border-indigo-500/40',
          activeView === 'ACTIVE' && 'ring-2 ring-indigo-500/60 border-indigo-500/50'
        )}
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-medium text-muted-foreground truncate">
            {t('stockBalance.inTransit.kpi.activeShipments', 'Active Shipments')}
          </span>
          <div className="p-1.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 shrink-0">
            <Truck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          </div>
        </div>
        <div className="mt-2 font-mono font-bold text-lg text-foreground tracking-tight">
          {formatLocaleNumber(kpi.activeShipmentsCount, i18n.language)}
        </div>
      </button>

      {/* 2. Units In Transit */}
      <button
        type="button"
        onClick={() => onSelectView('ACTIVE')}
        className="rounded-lg border bg-card p-3 shadow-xs flex flex-col justify-between text-left transition-all hover:border-blue-500/40"
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-medium text-muted-foreground truncate">
            {t('stockBalance.inTransit.kpi.unitsInTransit', 'Units In Transit')}
          </span>
          <div className="p-1.5 rounded-md bg-blue-50 dark:bg-blue-950/40 shrink-0">
            <Boxes className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          </div>
        </div>
        <div className="mt-2 font-mono font-bold text-lg text-foreground tracking-tight">
          {formatQty(kpi.totalUnitsInTransit)}
        </div>
      </button>

      {/* 3. Overdue SLA */}
      <button
        type="button"
        onClick={() => toggleView('OVERDUE')}
        className={cn(
          'rounded-lg border bg-card p-3 shadow-xs flex flex-col justify-between text-left transition-all hover:border-rose-500/40',
          activeView === 'OVERDUE' && 'ring-2 ring-rose-500/60 border-rose-500/50'
        )}
        title={t('stockBalance.kpi.clickToFilter', 'Click to filter')}
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-medium text-muted-foreground truncate">
            {t('stockBalance.inTransit.kpi.overdueSla', 'Overdue (> {{hours}}h)', {
              hours: formatLocaleNumber(kpi.slaHours, i18n.language),
            })}
          </span>
          <div className="p-1.5 rounded-md bg-rose-50 dark:bg-rose-950/40 shrink-0">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          </div>
        </div>
        <div className="mt-2 font-mono font-bold text-lg text-rose-600 dark:text-rose-400 tracking-tight">
          {formatLocaleNumber(kpi.overdueShipmentsCount, i18n.language)}
        </div>
      </button>

      {/* 4. Partial Receipts */}
      <button
        type="button"
        onClick={() => toggleView('PARTIAL')}
        className={cn(
          'rounded-lg border bg-card p-3 shadow-xs flex flex-col justify-between text-left transition-all hover:border-amber-500/40',
          activeView === 'PARTIAL' && 'ring-2 ring-amber-500/60 border-amber-500/50'
        )}
        title={t('stockBalance.kpi.clickToFilter', 'Click to filter')}
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-medium text-muted-foreground truncate">
            {t('stockBalance.inTransit.kpi.partialReceipts', 'Partial Receipts')}
          </span>
          <div className="p-1.5 rounded-md bg-amber-50 dark:bg-amber-950/40 shrink-0">
            <PackageOpen className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
        </div>
        <div className="mt-2 font-mono font-bold text-lg text-foreground tracking-tight">
          {formatLocaleNumber(kpi.partialReceiptsCount, i18n.language)}
        </div>
      </button>

      {/* 5. Settled (Last 30d) */}
      <button
        type="button"
        onClick={() => toggleView('SETTLED')}
        className={cn(
          'rounded-lg border bg-card p-3 shadow-xs flex flex-col justify-between text-left transition-all hover:border-emerald-500/40',
          activeView === 'SETTLED' && 'ring-2 ring-emerald-500/60 border-emerald-500/50'
        )}
        title={t('stockBalance.kpi.clickToFilter', 'Click to filter')}
      >
        <div className="flex items-center justify-between w-full">
          <span className="text-xs font-medium text-muted-foreground truncate">
            {t('stockBalance.inTransit.kpi.settled30d', 'Settled (30d)')}
          </span>
          <div className="p-1.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
        </div>
        <div className="mt-2 font-mono font-bold text-lg text-emerald-600 dark:text-emerald-400 tracking-tight">
          {formatLocaleNumber(kpi.settledLast30DaysCount, i18n.language)}
        </div>
      </button>
    </div>
  );
}
