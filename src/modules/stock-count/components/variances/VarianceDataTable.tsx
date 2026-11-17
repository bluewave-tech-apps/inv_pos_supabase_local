/**
 * Variance Line Data Table Component
 * Displays cutoff reconciliation, expected vs counted, and financial discrepancy metrics.
 * Feature: 019-stock-count-management (T042)
 */

import React from 'react';
import type { VarianceLineDTO } from '../../types/stock-count.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import { AlertTriangle, CheckCircle2, RotateCcw, FileSearch } from 'lucide-react';
import { toCountDecimal } from '../../utils/count-math';

interface VarianceDataTableProps {
  variances: VarianceLineDTO[];
  onRequestRecount?: (variance: VarianceLineDTO) => void;
  onInvestigate?: (variance: VarianceLineDTO) => void;
  isLoading?: boolean;
}

export const VarianceDataTable: React.FC<VarianceDataTableProps> = ({
  variances,
  onRequestRecount,
  onInvestigate,
  isLoading = false,
}) => {
  if (isLoading) {
    return (
      <div className="py-12 text-center text-muted-foreground animate-pulse">
        Reconciling cutoff ledger movements & calculating variances...
      </div>
    );
  }

  if (variances.length === 0) {
    return (
      <div className="py-12 text-center border rounded-lg bg-card text-muted-foreground">
        <p className="font-medium text-foreground">No variance lines evaluated</p>
        <p className="text-sm mt-1">Capture snapshot and execute counting before running variance analysis.</p>
      </div>
    );
  }

  return (
    <div className="border rounded-lg overflow-hidden bg-card shadow-sm">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Item / SKU</TableHead>
            <TableHead>Location</TableHead>
            <TableHead className="text-right">Snapshot</TableHead>
            <TableHead className="text-right">Net Movements</TableHead>
            <TableHead className="text-right">Expected</TableHead>
            <TableHead className="text-right">Physical Count</TableHead>
            <TableHead className="text-right">Variance Qty</TableHead>
            <TableHead className="text-right">Variance %</TableHead>
            <TableHead className="text-right">Variance Value</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {variances.map((line) => {
            const varQtyDecimal = toCountDecimal(line.varianceQuantity);
            const isZero = varQtyDecimal.isZero();
            const isSurplus = varQtyDecimal.gt(0);

            return (
              <TableRow key={line.id} className="hover:bg-muted/40 text-sm">
                <TableCell>
                  <div className="font-medium text-foreground">{line.productName}</div>
                  <div className="text-xs text-muted-foreground font-mono">{line.sku}</div>
                </TableCell>

                <TableCell>
                  {line.locationCode ? (
                    <Badge variant="outline" className="text-xs">
                      {line.locationCode}
                    </Badge>
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>

                <TableCell className="text-right font-mono text-xs">
                  {line.snapshotQuantity}
                </TableCell>

                <TableCell className="text-right font-mono text-xs">
                  {toCountDecimal(line.subsequentMovements).gte(0)
                    ? `+${line.subsequentMovements}`
                    : line.subsequentMovements}
                </TableCell>

                <TableCell className="text-right font-mono text-xs font-semibold">
                  {line.expectedQuantity}
                </TableCell>

                <TableCell className="text-right font-mono text-xs font-bold text-foreground">
                  {line.finalCountedQuantity}
                </TableCell>

                <TableCell className="text-right font-mono font-semibold">
                  {isZero ? (
                    <span className="text-muted-foreground flex items-center justify-end gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> 0.0000
                    </span>
                  ) : isSurplus ? (
                    <span className="text-emerald-600">+{line.varianceQuantity}</span>
                  ) : (
                    <span className="text-destructive">{line.varianceQuantity}</span>
                  )}
                </TableCell>

                <TableCell className="text-right font-mono text-xs">
                  {isZero ? (
                    <span className="text-muted-foreground">0.00%</span>
                  ) : (
                    <span className={isSurplus ? 'text-emerald-600' : 'text-destructive'}>
                      {line.variancePercentage}%
                    </span>
                  )}
                </TableCell>

                <TableCell className="text-right font-mono font-semibold">
                  {isZero ? (
                    <span className="text-muted-foreground">$0.00</span>
                  ) : isSurplus ? (
                    <span className="text-emerald-600">+${line.varianceValue}</span>
                  ) : (
                    <span className="text-destructive">-${toCountDecimal(line.varianceValue).abs().toFixed(2)}</span>
                  )}
                </TableCell>

                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    {onRequestRecount && line.requiresRecount && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onRequestRecount(line)}
                        className="h-7 px-2 text-xs text-amber-700 border-amber-300 hover:bg-amber-50"
                        title="Dispatch Round 2 Recount"
                      >
                        <RotateCcw className="w-3 h-3 mr-1" /> Recount
                      </Button>
                    )}

                    {onInvestigate && !isZero && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => onInvestigate(line)}
                        className="h-7 px-2 text-xs"
                        title="Log Root Cause Investigation"
                      >
                        <FileSearch className="w-3.5 h-3.5" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};
