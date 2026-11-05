/**
 * Inventory Ledger Table Component
 * Feature: 007-stock-balance-engine (US5 / T040)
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
import { ArrowDownLeft, ArrowUpRight, History, ShieldCheck, ChevronRight } from 'lucide-react';
import { InventoryLedgerEntryDTO } from '../../types/stock-balance.types';

interface InventoryLedgerTableProps {
  entries: InventoryLedgerEntryDTO[];
  isLoading?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  onReconstructAudit?: (entry: InventoryLedgerEntryDTO) => void;
  onSelectEntry?: (entry: InventoryLedgerEntryDTO) => void;
}

export function InventoryLedgerTable({
  entries,
  isLoading,
  hasMore,
  onLoadMore,
  onReconstructAudit,
  onSelectEntry,
}: InventoryLedgerTableProps) {
  const formatDateTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(undefined, {
        dateStyle: 'short',
        timeStyle: 'medium',
      });
    } catch {
      return iso;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'AVAILABLE':
        return <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">AVAILABLE</Badge>;
      case 'IN_TRANSIT':
        return <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">IN TRANSIT</Badge>;
      case 'QUARANTINED':
        return <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">QUARANTINE</Badge>;
      case 'DAMAGED':
        return <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">DAMAGED</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[160px]">Timestamp</TableHead>
              <TableHead>Transaction</TableHead>
              <TableHead>Item & SKU</TableHead>
              <TableHead>Warehouse / Loc</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Movement</TableHead>
              <TableHead className="text-right">Before → After</TableHead>
              <TableHead className="text-center w-[90px]">Audit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && entries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  Loading perpetual inventory ledger entries...
                </TableCell>
              </TableRow>
            ) : entries.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  No inventory movements recorded yet.
                </TableCell>
              </TableRow>
            ) : (
              entries.map((entry) => {
                const isPositive = entry.direction === 'IN';
                const qtyVal = isPositive ? entry.quantityIn : entry.quantityOut;

                return (
                  <TableRow
                    key={entry.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => onSelectEntry?.(entry)}
                  >
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {formatDateTime(entry.transactionDate)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium font-mono text-xs">{entry.transactionNumber}</span>
                        <span className="text-[11px] text-muted-foreground">{entry.transactionType}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium text-sm">{entry.itemName}</span>
                        <span className="text-xs text-muted-foreground font-mono">
                          {entry.inventoryCode} • {entry.sku}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col text-sm">
                        <span>{entry.warehouseName}</span>
                        {entry.locationCode && (
                          <span className="text-xs text-muted-foreground font-mono">
                            Loc: {entry.locationCode}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{getStatusBadge(entry.stockStatus)}</TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1 font-mono font-semibold">
                        {isPositive ? (
                          <span className="text-emerald-600 dark:text-emerald-400 flex items-center">
                            <ArrowUpRight className="h-3.5 w-3.5 mr-0.5" />
                            +{parseFloat(qtyVal).toFixed(4)}
                          </span>
                        ) : (
                          <span className="text-rose-600 dark:text-rose-400 flex items-center">
                            <ArrowDownLeft className="h-3.5 w-3.5 mr-0.5" />
                            -{parseFloat(qtyVal).toFixed(4)}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      <span className="text-muted-foreground">{parseFloat(entry.quantityBefore).toFixed(2)}</span>
                      <span className="mx-1 text-muted-foreground">→</span>
                      <span className="font-semibold">{parseFloat(entry.quantityAfter).toFixed(2)}</span>
                    </TableCell>
                    <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 hover:bg-muted"
                        title="Reconstruct historical balance at this timestamp"
                        onClick={() => onReconstructAudit?.(entry)}
                      >
                        <History className="h-4 w-4 text-primary" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {hasMore && (
        <div className="flex justify-center pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onLoadMore}
            disabled={isLoading}
            className="w-full max-w-xs"
          >
            {isLoading ? 'Loading...' : 'Load Older Movements'}
          </Button>
        </div>
      )}
    </div>
  );
}

