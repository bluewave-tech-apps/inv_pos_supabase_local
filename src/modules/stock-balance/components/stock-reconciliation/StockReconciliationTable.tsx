/**
 * Stock Reconciliation Table Component
 * Feature: 007-stock-balance-engine (US8 / T056)
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { CheckCircle2, AlertTriangle, ShieldCheck, Scale } from 'lucide-react';
import { formatLocaleDateTime, formatLocaleNumber } from '@/lib/i18n/format';
import type { ReconciliationDTO } from '../../types/stock-balance.types';

interface StockReconciliationTableProps {
  reconciliations: ReconciliationDTO[];
  isLoading?: boolean;
  onSelectReconciliation?: (recon: ReconciliationDTO) => void;
  onResolveDiscrepancy?: (recon: ReconciliationDTO) => void;
}

export function StockReconciliationTable({
  reconciliations,
  isLoading,
  onSelectReconciliation,
  onResolveDiscrepancy,
}: StockReconciliationTableProps) {
  const { t, i18n } = useTranslation();

  const getStatusBadge = (status: string, discrepantCount: number) => {
    switch (status) {
      case 'BALANCED':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            <CheckCircle2 className="w-3 h-3 me-1" />
            {t('stockBalance.reconciliation.statuses.BALANCED', 'Balanced')}
          </Badge>
        );
      case 'DISCREPANCY_DETECTED':
        return (
          <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
            <AlertTriangle className="w-3 h-3 me-1" />
            {t('stockBalance.reconciliation.statuses.varianceCount', {
              count: formatLocaleNumber(discrepantCount, i18n.language),
            })}
          </Badge>
        );
      case 'RESOLVED':
        return (
          <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
            <ShieldCheck className="w-3 h-3 me-1" />
            {t('stockBalance.reconciliation.statuses.RESOLVED', 'Resolved')}
          </Badge>
        );
      default:
        return (
          <Badge variant="outline">
            {t(`stockBalance.reconciliation.statuses.${status}`, status)}
          </Badge>
        );
    }
  };

  return (
    <div className="rounded-md border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('stockBalance.reconciliation.table.auditNumber', 'Audit / Rec #')}</TableHead>
            <TableHead>{t('stockBalance.reconciliation.table.warehouse', 'Warehouse')}</TableHead>
            <TableHead>{t('stockBalance.reconciliation.table.status', 'Status')}</TableHead>
            <TableHead className="text-center">
              {t('stockBalance.reconciliation.table.itemsAudited', 'Items Audited')}
            </TableHead>
            <TableHead className="text-center">
              {t('stockBalance.reconciliation.table.discrepantItems', 'Discrepant Items')}
            </TableHead>
            <TableHead>{t('stockBalance.reconciliation.table.auditDate', 'Audit Date')}</TableHead>
            <TableHead className="text-end w-[140px]">
              {t('stockBalance.reconciliation.table.actions', 'Action')}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableRow>
              <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                {t('stockBalance.reconciliation.table.loading', 'Loading reconciliation records...')}
              </TableCell>
            </TableRow>
          ) : reconciliations.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                <div className="flex flex-col items-center justify-center gap-1">
                  <Scale className="w-6 h-6 text-muted-foreground/60" />
                  <p>{t('stockBalance.reconciliation.table.emptyTitle', 'No reconciliation audits run yet.')}</p>
                </div>
              </TableCell>
            </TableRow>
          ) : (
            reconciliations.map((recon) => (
              <TableRow
                key={recon.id}
                className="cursor-pointer hover:bg-muted/40"
                onClick={() => onSelectReconciliation?.(recon)}
              >
                <TableCell className="font-mono font-medium text-xs">
                  {recon.reconciliationNumber}
                </TableCell>
                <TableCell className="text-sm font-medium">{recon.warehouseName}</TableCell>
                <TableCell>{getStatusBadge(recon.status, recon.discrepantItemsCount)}</TableCell>
                <TableCell className="text-center font-mono text-sm">
                  {formatLocaleNumber(recon.totalItemsChecked, i18n.language)}
                </TableCell>
                <TableCell className="text-center font-mono text-sm">
                  <span
                    className={
                      recon.discrepantItemsCount > 0
                        ? 'text-rose-600 font-bold'
                        : 'text-muted-foreground'
                    }
                  >
                    {formatLocaleNumber(recon.discrepantItemsCount, i18n.language)}
                  </span>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {formatLocaleDateTime(recon.reconciliationDate, i18n.language)}
                </TableCell>
                <TableCell className="text-end" onClick={(e) => e.stopPropagation()}>
                  {recon.status === 'DISCREPANCY_DETECTED' ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-rose-200 text-rose-700 hover:bg-rose-50 h-7 text-xs"
                      onClick={() => onResolveDiscrepancy?.(recon)}
                    >
                      {t('stockBalance.reconciliation.table.resolveAction', 'Resolve Variance')}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => onSelectReconciliation?.(recon)}
                    >
                      {t('stockBalance.reconciliation.table.viewDetails', 'View Details')}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

