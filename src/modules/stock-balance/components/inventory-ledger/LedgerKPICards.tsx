/**
 * Stock Ledger & Movements KPI Summary Cards
 * Feature: 007-stock-balance-engine & 011-inventory-transfers
 */

import React from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Scale,
  Truck,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { formatLocaleCurrency, formatLocaleNumber } from '@/lib/i18n/format';
import type { InventoryLedgerSummaryDTO } from '../../types/stock-balance.types';

interface LedgerKPICardsProps {
  summary?: InventoryLedgerSummaryDTO;
  isLoading?: boolean;
  canViewCost?: boolean;
}

function formatQty(val?: string | null, language?: string): string {
  if (!val) return formatLocaleNumber(0, language);
  const num = parseFloat(val);
  if (Number.isNaN(num)) return formatLocaleNumber(0, language);
  return formatLocaleNumber(num, language, {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 4,
  });
}

function formatMoney(val?: string | null, language?: string): string {
  if (!val) return formatLocaleCurrency(0, 'EGP', language);
  const num = parseFloat(val);
  if (Number.isNaN(num)) return formatLocaleCurrency(0, 'EGP', language);
  return formatLocaleCurrency(num, 'EGP', language);
}

export function LedgerKPICards({
  summary,
  isLoading,
  canViewCost = false,
}: LedgerKPICardsProps) {
  const { t, i18n } = useTranslation();

  const netVal = summary ? parseFloat(summary.netQuantityDelta) : 0;
  const isNetPositive = netVal >= 0;
  const hasOverdueTransit = (summary?.overdueInTransitCount ?? 0) > 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      {/* 1. Total Movements */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0 }}
        className="rounded-lg border border-border/60 bg-card p-3.5 shadow-sm"
      >
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{t('inventory.movementsPage.kpi.totalMovements', 'Total Movements')}</span>
          <Activity className="h-4 w-4 text-sky-400" />
        </div>
        <div className="mt-1.5 text-2xl font-bold font-mono tracking-tight">
          {isLoading ? '—' : formatLocaleNumber(summary?.totalMovements ?? 0, i18n.language)}
        </div>
        <div className="mt-1.5 flex items-center gap-2 text-[11px] text-muted-foreground">
          <span>
            {t('inventory.movementsPage.kpi.transfersCount', {
              defaultValue: '{{count}} transfers',
              count: summary?.transfersCount ?? 0,
            })}
          </span>
          <span>•</span>
          <span>
            {t('inventory.movementsPage.kpi.adjustmentsCount', {
              defaultValue: '{{count}} adj/rev',
              count: summary?.adjustmentsAndReversalsCount ?? 0,
            })}
          </span>
        </div>
      </motion.div>

      {/* 2. Total Inbound */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.04 }}
        className="rounded-lg border border-border/60 bg-card p-3.5 shadow-sm"
      >
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{t('inventory.movementsPage.kpi.inboundQty', 'Inbound Volume (+)')}</span>
          <ArrowUpRight className="h-4 w-4 text-emerald-500" />
        </div>
        <div className="mt-1.5 text-2xl font-bold font-mono tracking-tight text-emerald-500">
          {isLoading ? '—' : `+${formatQty(summary?.totalInboundQuantity, i18n.language)}`}
        </div>
        <div className="mt-1.5 text-[11px] text-muted-foreground font-mono">
          {canViewCost && summary?.totalInboundValuation !== null
            ? t('inventory.movementsPage.kpi.valuation', {
                defaultValue: 'Value: {{val}}',
                val: formatMoney(summary?.totalInboundValuation, i18n.language),
              })
            : t('inventory.movementsPage.kpi.inboundHint', 'Receipts, returns & positive adj.')}
        </div>
      </motion.div>

      {/* 3. Total Outbound */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.08 }}
        className="rounded-lg border border-border/60 bg-card p-3.5 shadow-sm"
      >
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{t('inventory.movementsPage.kpi.outboundQty', 'Outbound Volume (-)')}</span>
          <ArrowDownLeft className="h-4 w-4 text-rose-500" />
        </div>
        <div className="mt-1.5 text-2xl font-bold font-mono tracking-tight text-rose-500">
          {isLoading ? '—' : `-${formatQty(summary?.totalOutboundQuantity, i18n.language)}`}
        </div>
        <div className="mt-1.5 text-[11px] text-muted-foreground font-mono">
          {canViewCost && summary?.totalOutboundValuation !== null
            ? t('inventory.movementsPage.kpi.valuation', {
                defaultValue: 'Value: {{val}}',
                val: formatMoney(summary?.totalOutboundValuation, i18n.language),
              })
            : t('inventory.movementsPage.kpi.outboundHint', 'Sales, dispatches & write-offs')}
        </div>
      </motion.div>

      {/* 4. Net Movement Delta */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.12 }}
        className="rounded-lg border border-border/60 bg-card p-3.5 shadow-sm"
      >
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{t('inventory.movementsPage.kpi.netDelta', 'Net Ledger Delta')}</span>
          <Scale className="h-4 w-4 text-amber-400" />
        </div>
        <div
          className={`mt-1.5 text-2xl font-bold font-mono tracking-tight ${
            isNetPositive ? 'text-emerald-500' : 'text-rose-500'
          }`}
        >
          {isLoading
            ? '—'
            : `${isNetPositive ? '+' : ''}${formatQty(summary?.netQuantityDelta, i18n.language)}`}
        </div>
        <div className="mt-1.5 text-[11px] text-muted-foreground">
          {t('inventory.movementsPage.kpi.netHint', 'Σ(In) − Σ(Out) for active filter')}
        </div>
      </motion.div>

      {/* 5. Active Virtual Transit & SLA */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.16 }}
        className={`rounded-lg border p-3.5 shadow-sm ${
          hasOverdueTransit
            ? 'border-amber-500/50 bg-amber-500/5'
            : 'border-border/60 bg-card'
        }`}
      >
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{t('inventory.movementsPage.kpi.activeInTransit', 'Active In-Transit')}</span>
          <Truck className="h-4 w-4 text-blue-400" />
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="text-2xl font-bold font-mono tracking-tight text-blue-500 dark:text-blue-400">
            {isLoading ? '—' : formatQty(summary?.activeInTransitUnits, i18n.language)}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {t('inventory.movementsPage.kpi.activeTransfers', {
              defaultValue: '({{count}} active)',
              count: summary?.activeInTransitTransfersCount ?? 0,
            })}
          </span>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-1">
          {hasOverdueTransit ? (
            <Badge
              variant="outline"
              className="border-amber-500/60 bg-amber-500/10 text-amber-600 dark:text-amber-300 text-[10px] px-1.5 py-0"
            >
              <AlertTriangle className="h-3 w-3 me-1" />
              {t('inventory.movementsPage.kpi.overdueSla', {
                defaultValue: '{{count}} overdue (>{{hours}}h)',
                count: summary?.overdueInTransitCount ?? 0,
                hours: summary?.inTransitSlaHours ?? 48,
              })}
            </Badge>
          ) : (
            <span className="text-[11px] text-muted-foreground">
              {t('inventory.movementsPage.kpi.slaOk', 'Virtual Transit SLA OK')}
            </span>
          )}
          <Link
            to="/inventory/transfers/reports"
            className="inline-flex items-center gap-0.5 text-[11px] text-primary hover:underline shrink-0"
          >
            <span>{t('inventory.movementsPage.kpi.agingLink', 'Aging')}</span>
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
