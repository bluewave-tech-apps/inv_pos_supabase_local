/**
 * Statutory Compliance Matrix Table Component
 * Feature: 009-supplier-management (US10: T082)
 * @module modules/suppliers/components/reports/ComplianceMatrixTable
 */

import React, { useState } from 'react';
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
  Filter,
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
  const [filterMode, setFilterMode] = useState<'ALL' | 'COMPLIANT' | 'NON_COMPLIANT'>('ALL');

  const filteredRows = rows.filter((r) => {
    if (filterMode === 'COMPLIANT') return r.isCompliant;
    if (filterMode === 'NON_COMPLIANT') return !r.isCompliant;
    return true;
  });

  const getDocBadge = (status: string, expiry: string | null) => {
    switch (status) {
      case 'VERIFIED':
        return (
          <div className="flex flex-col">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3 w-3" />
              Verified
            </span>
            {expiry && <span className="text-[10px] text-muted-foreground font-mono">{expiry}</span>}
          </div>
        );
      case 'EXPIRED':
        return (
          <div className="flex flex-col">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 dark:text-rose-400">
              <XCircle className="h-3 w-3" />
              Expired
            </span>
            {expiry && <span className="text-[10px] text-rose-500 font-mono">{expiry}</span>}
          </div>
        );
      case 'PENDING':
        return (
          <div className="flex flex-col">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-3 w-3" />
              Pending Review
            </span>
            {expiry && <span className="text-[10px] text-muted-foreground font-mono">{expiry}</span>}
          </div>
        );
      case 'MISSING':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded">
            Missing *
          </span>
        );
      default:
        return <span className="text-[11px] text-muted-foreground">N/A</span>;
    }
  };

  return (
    <Card className="border border-border/80 shadow-xs">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <div className="space-y-1">
          <CardTitle className="text-base font-semibold tracking-tight text-foreground flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <span>Statutory Document Compliance Matrix</span>
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Auditing Commercial Registration, Tax Cards, and Certifications
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick Filters */}
          <div className="flex items-center rounded-lg border bg-muted/40 p-0.5 text-xs">
            <button
              onClick={() => setFilterMode('ALL')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filterMode === 'ALL'
                  ? 'bg-background font-semibold shadow-xs text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              All ({rows.length})
            </button>
            <button
              onClick={() => setFilterMode('COMPLIANT')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filterMode === 'COMPLIANT'
                  ? 'bg-background font-semibold shadow-xs text-emerald-600'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Compliant ({rows.filter((r) => r.isCompliant).length})
            </button>
            <button
              onClick={() => setFilterMode('NON_COMPLIANT')}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                filterMode === 'NON_COMPLIANT'
                  ? 'bg-background font-semibold shadow-xs text-rose-600'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Non-Compliant ({rows.filter((r) => !r.isCompliant).length})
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
              <span>Export CSV</span>
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="text-xs">Supplier</TableHead>
              <TableHead className="text-xs">Compliance Status</TableHead>
              <TableHead className="text-xs">Commercial Reg. (CR)</TableHead>
              <TableHead className="text-xs">Tax Card / VAT</TableHead>
              <TableHead className="text-xs">Quality / ISO</TableHead>
              <TableHead className="text-xs text-right">Earliest Expiry</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-sm text-muted-foreground">
                  No suppliers found matching the selected compliance filter.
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
                        Compliant
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400">
                        <ShieldAlert className="h-3 w-3" />
                        Non-Compliant
                      </span>
                    )}
                  </TableCell>

                  <TableCell>
                    {getDocBadge(r.commercialRegistrationStatus, r.commercialRegistrationExpiry)}
                  </TableCell>

                  <TableCell>
                    {getDocBadge(r.taxCardStatus, r.taxCardExpiry)}
                  </TableCell>

                  <TableCell>
                    {getDocBadge(r.qualityCertificateStatus, r.qualityCertificateExpiry)}
                  </TableCell>

                  <TableCell className="text-right">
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
                          ? 'Expired'
                          : `${r.daysToEarliestExpiration}d`}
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

