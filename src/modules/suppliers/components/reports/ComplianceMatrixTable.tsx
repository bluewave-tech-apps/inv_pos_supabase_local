/**
 * Statutory Compliance Matrix Table Component
 * Feature: 009-supplier-management (US10: T082)
 * @module modules/suppliers/components/reports/ComplianceMatrixTable
 */

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatLocaleDate, formatLocaleNumber } from '@/lib/i18n/format';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table';
import {
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
} from 'lucide-react';
import type { SupplierComplianceMatrixRowDTO } from '../../types/supplier.types';

interface ComplianceMatrixTableProps {
  rows: SupplierComplianceMatrixRowDTO[];
  onExportCsv?: () => void;
  isExporting?: boolean;
}

export const ComplianceMatrixTable: React.FC<ComplianceMatrixTableProps> = ({
  rows,
  onExportCsv,
  isExporting,
}) => {
  const { t, i18n } = useTranslation('suppliers');
  const [filterMode, setFilterMode] = useState<'ALL' | 'COMPLIANT' | 'NON_COMPLIANT'>('ALL');

  const filteredRows = rows.filter((r) => {
    if (filterMode === 'COMPLIANT') return r.isCompliant;
    if (filterMode === 'NON_COMPLIANT') return !r.isCompliant;
    return true;
  });

  const getDocBadge = (status: string, expiry: string | null) => {
    const formattedExpiry = expiry ? formatLocaleDate(expiry, i18n.language) : null;
    switch (status) {
      case 'VERIFIED':
        return (
          <div className="flex flex-col">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3 w-3" />
              {t('reports.complianceMatrix.verified')}
            </span>
            {formattedExpiry && (
              <span className="text-[10px] text-muted-foreground font-mono">
                {formattedExpiry}
              </span>
            )}
          </div>
        );
      case 'EXPIRED':
        return (
          <div className="flex flex-col">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400">
              <XCircle className="h-3 w-3" />
              {t('reports.complianceMatrix.expired')}
            </span>
            {formattedExpiry && (
              <span className="text-[10px] text-rose-500 font-mono">{formattedExpiry}</span>
            )}
          </div>
        );
      case 'PENDING':
        return (
          <div className="flex flex-col">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-3 w-3" />
              {t('reports.complianceMatrix.pendingReview')}
            </span>
            {formattedExpiry && (
              <span className="text-[10px] text-muted-foreground font-mono">
                {formattedExpiry}
              </span>
            )}
          </div>
        );
      case 'MISSING':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded">
            {t('reports.complianceMatrix.missing')}
          </span>
        );
      default:
        return (
          <span className="text-[11px] text-muted-foreground">
            {t('reports.complianceMatrix.na')}
          </span>
        );
    }
  };

  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <div className="space-y-1">
          <CardTitle className="text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <span>{t('reports.complianceMatrix.title')}</span>
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {t('reports.complianceMatrix.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Filters */}
          <div className="flex items-center rounded-lg border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFilterMode('ALL')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filterMode === 'ALL'
                  ? 'bg-background font-semibold shadow-xs text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('reports.complianceMatrix.filterAll', {
                count: formatLocaleNumber(rows.length, i18n.language),
              })}
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('COMPLIANT')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filterMode === 'COMPLIANT'
                  ? 'bg-background font-semibold shadow-xs text-emerald-600'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('reports.complianceMatrix.filterCompliant', {
                count: formatLocaleNumber(rows.filter((r) => r.isCompliant).length, i18n.language),
              })}
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('NON_COMPLIANT')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filterMode === 'NON_COMPLIANT'
                  ? 'bg-background font-semibold shadow-xs text-rose-600'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('reports.complianceMatrix.filterNonCompliant', {
                count: formatLocaleNumber(rows.filter((r) => !r.isCompliant).length, i18n.language),
              })}
            </button>
          </div>

          {onExportCsv && (
            <Button
              variant="outline"
              size="sm"
              onClick={onExportCsv}
              disabled={isExporting}
              className="h-8 gap-1.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t('reports.exportCsv')}</span>
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="text-xs">{t('reports.complianceMatrix.supplier')}</TableHead>
              <TableHead className="text-xs">
                {t('reports.complianceMatrix.complianceStatus')}
              </TableHead>
              <TableHead className="text-xs">
                {t('reports.complianceMatrix.commercialReg')}
              </TableHead>
              <TableHead className="text-xs">{t('reports.complianceMatrix.taxCard')}</TableHead>
              <TableHead className="text-xs">{t('reports.complianceMatrix.qualityIso')}</TableHead>
              <TableHead className="text-xs text-end">
                {t('reports.complianceMatrix.earliestExpiry')}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                  {t('reports.complianceMatrix.empty')}
                </TableCell>
              </TableRow>
            ) : (
              filteredRows.map((r) => (
                <TableRow key={r.supplierId} className="hover:bg-muted/30">
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold text-foreground">
                        {r.supplierName}
                      </span>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        {r.supplierCode}
                      </span>
                    </div>
                  </TableCell>

                  <TableCell>
                    {r.isCompliant ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                        <ShieldCheck className="h-3 w-3" />
                        {t('reports.complianceMatrix.compliant')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400">
                        <ShieldAlert className="h-3 w-3" />
                        {t('reports.complianceMatrix.nonCompliant')}
                      </span>
                    )}
                  </TableCell>

                  <TableCell>
                    {getDocBadge(r.commercialRegistrationStatus, r.commercialRegistrationExpiry)}
                  </TableCell>

                  <TableCell>{getDocBadge(r.taxCardStatus, r.taxCardExpiry)}</TableCell>

                  <TableCell>
                    {getDocBadge(r.qualityCertificateStatus, r.qualityCertificateExpiry)}
                  </TableCell>

                  <TableCell className="text-end">
                    {r.daysToEarliestExpiration !== null ? (
                      <span
                        className={`text-xs font-mono font-bold ${
                          r.daysToEarliestExpiration <= 0
                            ? 'text-rose-600'
                            : r.daysToEarliestExpiration <= 30
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                        }`}
                      >
                        {r.daysToEarliestExpiration <= 0
                          ? t('reports.complianceMatrix.expired')
                          : t('reports.complianceMatrix.daysShort', {
                              days: formatLocaleNumber(r.daysToEarliestExpiration, i18n.language),
                            })}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground font-mono">-</span>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
};

