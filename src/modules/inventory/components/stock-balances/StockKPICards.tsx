/**
 * Stock Dashboard KPI Cards Component
 * Feature: 007-stock-balance-engine (US11 / T073)
 */

import React from 'react';
import {
  Boxes,
  PackageCheck,
  Bookmark,
  Truck,
  ShieldAlert,
  AlertCircle,
  Layers,
} from 'lucide-react';
import type { StockKPISummary } from '../../types/stock-balance.types';

interface StockKPICardsProps {
  kpi?: StockKPISummary;
  isLoading?: boolean;
}

export function StockKPICards({ kpi, isLoading }: StockKPICardsProps) {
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
    return isNaN(num) ? '0' : num.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  };

  const cards = [
    {
      title: 'Items Tracked',
      value: kpi.totalItemsTracked.toLocaleString(),
      icon: Boxes,
      color: 'text-primary',
      bgColor: 'bg-primary/10',
    },
    {
      title: 'Physical On Hand',
      value: formatQty(kpi.totalQuantityOnHand),
      icon: Layers,
      color: 'text-blue-600 dark:text-blue-400',
      bgColor: 'bg-blue-50 dark:bg-blue-950/40',
    },
    {
      title: 'Sellable Available',
      value: formatQty(kpi.totalQuantityAvailable),
      icon: PackageCheck,
      color: 'text-emerald-600 dark:text-emerald-400',
      bgColor: 'bg-emerald-50 dark:bg-emerald-950/40',
    },
    {
      title: 'Allocated / Reserved',
      value: formatQty(kpi.totalQuantityReserved),
      icon: Bookmark,
      color: 'text-amber-600 dark:text-amber-400',
      bgColor: 'bg-amber-50 dark:bg-amber-950/40',
    },
    {
      title: 'In Transit',
      value: formatQty(kpi.inTransitQuantity),
      icon: Truck,
      color: 'text-indigo-600 dark:text-indigo-400',
      bgColor: 'bg-indigo-50 dark:bg-indigo-950/40',
    },
    {
      title: 'Quarantine / Damaged',
      value: formatQty(parseFloat(kpi.quarantinedQuantity || '0') + parseFloat(kpi.damagedQuantity || '0')),
      icon: ShieldAlert,
      color: 'text-rose-600 dark:text-rose-400',
      bgColor: 'bg-rose-50 dark:bg-rose-950/40',
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.title}
            className="rounded-lg border bg-card p-3 shadow-xs flex flex-col justify-between"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground truncate">
                {card.title}
              </span>
              <div className={`p-1.5 rounded-md ${card.bgColor}`}>
                <Icon className={`w-3.5 h-3.5 ${card.color}`} />
              </div>
            </div>
            <div className="mt-2 font-mono font-bold text-lg text-foreground tracking-tight">
              {card.value}
            </div>
          </div>
        );
      })}
    </div>
  );
}

