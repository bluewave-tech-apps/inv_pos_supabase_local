/**
 * Count Approval Queue Table Component
 * Displays count sessions pending review with variance threshold alerts.
 * Feature: 019-stock-count-management (T055)
 */

import React from 'react';
import { Link } from '@tanstack/react-router';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ShieldCheck, Eye, ArrowRight, AlertTriangle } from 'lucide-react';

export interface ApprovalQueueItem {
  id: string;
  sessionNumber: string;
  name: string;
  countType: string;
  lockMode: string;
  warehouseName: string;
  warehouseCode: string;
  supervisorName: string;
  createdAt: Date | string;
  totalDiscrepancyValue: string;
  shortageLinesCount: number;
  surplusLinesCount: number;
  totalVarianceLines: number;
}

interface CountApprovalQueueProps {
  items: ApprovalQueueItem[];
  onReview: (item: ApprovalQueueItem) => void;
  isLoading?: boolean;
}

export function CountApprovalQueue({
  items,
  onReview,
  isLoading = false,
}: CountApprovalQueueProps) {
  if (items.length === 0 && !isLoading) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center p-12 text-center">
          <ShieldCheck className="w-12 h-12 text-muted-foreground/50 mb-3" />
          <h3 className="font-semibold text-lg">No Pending Approvals</h3>
          <p className="text-sm text-muted-foreground max-w-sm mt-1">
            All submitted stock count sessions have been reviewed and approved or adjusted.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-primary" />
          Pending Approvals Queue ({items.length})
        </CardTitle>
        <CardDescription>
          Stock count sessions awaiting managerial authorization and ledger adjustment posting.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Session #</TableHead>
              <TableHead>Warehouse</TableHead>
              <TableHead>Count Type</TableHead>
              <TableHead>Variance Lines</TableHead>
              <TableHead>Discrepancy Impact</TableHead>
              <TableHead>Supervisor</TableHead>
              <TableHead>Submitted At</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const discrepancyNum = parseFloat(item.totalDiscrepancyValue);
              const isHighImpact = discrepancyNum > 5000;

              return (
                <TableRow key={item.id}>
                  <TableCell className="font-mono font-medium">
                    <Link
                      to={`/inventory/count/${item.id}` as any}
                      className="hover:underline text-primary"
                    >
                      {item.sessionNumber}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {item.warehouseName}
                    <span className="text-xs text-muted-foreground block font-mono">
                      {item.warehouseCode}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{item.countType}</Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2 text-xs">
                      {item.shortageLinesCount > 0 && (
                        <span className="text-red-600 font-medium">
                          -{item.shortageLinesCount} Short
                        </span>
                      )}
                      {item.surplusLinesCount > 0 && (
                        <span className="text-emerald-600 font-medium">
                          +{item.surplusLinesCount} Surplus
                        </span>
                      )}
                      {item.shortageLinesCount === 0 && item.surplusLinesCount === 0 && (
                        <span className="text-muted-foreground">0 variances</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      {isHighImpact && (
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      )}
                      <span
                        className={`font-mono text-sm font-semibold ${
                          isHighImpact ? 'text-amber-600' : 'text-foreground'
                        }`}
                      >
                        {item.totalDiscrepancyValue}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">{item.supervisorName}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="default"
                        onClick={() => onReview(item)}
                      >
                        Review
                        <ArrowRight className="w-3.5 h-3.5 ml-1" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
