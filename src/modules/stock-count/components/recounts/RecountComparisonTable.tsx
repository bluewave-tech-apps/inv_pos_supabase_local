/**
 * Multi-Round Recount Comparison Table
 * Displays side-by-side count rounds without mutating historical entries.
 * Feature: 019-stock-count-management (T048)
 */

import React from 'react';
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
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { CheckCircle2, History, AlertTriangle } from 'lucide-react';

interface MultiRoundComparisonData {
  variance: {
    id: string;
    snapshotQuantity: string;
    expectedQuantity: string;
    finalCountedQuantity: string;
    varianceQuantity: string;
    variancePercentage: string;
    varianceValue: string;
    recountStatus: string;
    inventoryItem?: {
      inventoryCode: string;
      productVariant?: {
        variantName: string;
        product?: { name: string };
      };
    };
  };
  entries: Array<{
    id: string;
    roundNumber: number;
    physicalQuantity: string;
    counterName: string;
    createdAt: Date | string;
    notes?: string | null;
  }>;
  recounts: Array<{
    id: string;
    roundNumber: number;
    status: string;
    recountReason: string;
    assigneeName: string;
    requestedByName?: string | null;
  }>;
}

interface RecountComparisonTableProps {
  data: MultiRoundComparisonData;
  onAcceptRound?: (roundNumber: number) => void;
  isResolving?: boolean;
}

export function RecountComparisonTable({
  data,
  onAcceptRound,
  isResolving = false,
}: RecountComparisonTableProps) {
  const { variance, entries, recounts } = data;

  // Group entries by round number
  const round1 = entries.find((e) => e.roundNumber === 1);
  const round2 = entries.find((e) => e.roundNumber === 2);
  const round3 = entries.find((e) => e.roundNumber === 3);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'RESOLVED':
        return <Badge className="bg-emerald-600 text-white">RESOLVED</Badge>;
      case 'COMPLETED':
        return <Badge className="bg-blue-600 text-white">COMPLETED</Badge>;
      case 'REQUESTED':
        return <Badge variant="outline" className="text-amber-600 border-amber-300">REQUESTED</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <History className="w-5 h-5 text-primary" />
              Multi-Round Count Comparison
            </CardTitle>
            <CardDescription>
              {variance.inventoryItem?.productVariant?.product?.name} (
              {variance.inventoryItem?.inventoryCode})
            </CardDescription>
          </div>
          <div>{getStatusBadge(variance.recountStatus)}</div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Baseline expectations */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-lg bg-muted/40 border">
          <div>
            <span className="text-xs text-muted-foreground block">Snapshot Baseline</span>
            <span className="font-semibold text-sm">{variance.snapshotQuantity}</span>
          </div>
          <div>
            <span className="text-xs text-muted-foreground block">Expected at Cutoff</span>
            <span className="font-semibold text-sm">{variance.expectedQuantity}</span>
          </div>
          <div>
            <span className="text-xs text-muted-foreground block">Final Accepted</span>
            <span className="font-semibold text-sm">{variance.finalCountedQuantity}</span>
          </div>
          <div>
            <span className="text-xs text-muted-foreground block">Variance Value</span>
            <span
              className={`font-semibold text-sm ${
                parseFloat(variance.varianceValue) < 0
                  ? 'text-red-600'
                  : parseFloat(variance.varianceValue) > 0
                  ? 'text-emerald-600'
                  : 'text-muted-foreground'
              }`}
            >
              {variance.varianceValue}
            </span>
          </div>
        </div>

        {/* Side-by-side round history */}
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/30">
              <TableRow>
                <TableHead className="w-32">Metric</TableHead>
                <TableHead>Round 1 (Initial)</TableHead>
                <TableHead>Round 2 (Recount)</TableHead>
                {round3 && <TableHead>Round 3 (Arbitration)</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell className="font-medium text-xs text-muted-foreground">Counter</TableCell>
                <TableCell>{round1?.counterName ?? '—'}</TableCell>
                <TableCell>{round2?.counterName ?? (recounts[0]?.assigneeName ? `${recounts[0].assigneeName} (Assigned)` : '—')}</TableCell>
                {round3 && <TableCell>{round3.counterName}</TableCell>}
              </TableRow>

              <TableRow>
                <TableCell className="font-medium text-xs text-muted-foreground">Counted Qty</TableCell>
                <TableCell className="font-mono font-semibold">{round1?.physicalQuantity ?? '—'}</TableCell>
                <TableCell className="font-mono font-semibold">{round2?.physicalQuantity ?? '—'}</TableCell>
                {round3 && <TableCell className="font-mono font-semibold">{round3.physicalQuantity}</TableCell>}
              </TableRow>

              <TableRow>
                <TableCell className="font-medium text-xs text-muted-foreground">Timestamp</TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {round1?.createdAt ? new Date(round1.createdAt).toLocaleString() : '—'}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {round2?.createdAt ? new Date(round2.createdAt).toLocaleString() : '—'}
                </TableCell>
                {round3 && (
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(round3.createdAt).toLocaleString()}
                  </TableCell>
                )}
              </TableRow>

              <TableRow>
                <TableCell className="font-medium text-xs text-muted-foreground">Notes</TableCell>
                <TableCell className="text-xs">{round1?.notes || '—'}</TableCell>
                <TableCell className="text-xs">{round2?.notes || recounts[0]?.recountReason || '—'}</TableCell>
                {round3 && <TableCell className="text-xs">{round3.notes || '—'}</TableCell>}
              </TableRow>

              {onAcceptRound && variance.recountStatus !== 'RESOLVED' && (
                <TableRow className="bg-muted/10">
                  <TableCell className="font-medium text-xs text-muted-foreground">Action</TableCell>
                  <TableCell>
                    {round1 && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isResolving}
                        onClick={() => onAcceptRound(1)}
                        className="text-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-primary" />
                        Accept R1
                      </Button>
                    )}
                  </TableCell>
                  <TableCell>
                    {round2 && (
                      <Button
                        size="sm"
                        variant="default"
                        disabled={isResolving}
                        onClick={() => onAcceptRound(2)}
                        className="text-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                        Accept R2
                      </Button>
                    )}
                  </TableCell>
                  {round3 && (
                    <TableCell>
                      <Button
                        size="sm"
                        variant="default"
                        disabled={isResolving}
                        onClick={() => onAcceptRound(3)}
                        className="text-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                        Accept R3
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
