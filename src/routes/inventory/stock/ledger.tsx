/**
 * Perpetual Inventory Ledger Audit Route View
 * Feature: 007-stock-balance-engine (US5 / T042)
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  FileText,
  RefreshCw,
  Search,
  Filter,
  History,
  ArrowLeft,
  ShieldCheck,
  Calendar,
  Layers,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { getInventoryLedgerEntriesServerFn } from '@/modules/inventory/api/inventory-ledger.server';
import { InventoryLedgerTable } from '@/modules/inventory/components/inventory-ledger/InventoryLedgerTable';
import { HistoricalReconstructionDialog } from '@/modules/inventory/components/inventory-ledger/HistoricalReconstructionDialog';
import { InventoryLedgerEntryDTO } from '@/modules/inventory/types/stock-balance.types';

export const Route = createFileRoute('/inventory/stock/ledger')({
  component: InventoryLedgerPage,
});

export function InventoryLedgerPage() {
  const [search, setSearch] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [accumulatedEntries, setAccumulatedEntries] = useState<InventoryLedgerEntryDTO[]>([]);

  // Reconstruction modal state
  const [isReconstructionOpen, setIsReconstructionOpen] = useState(false);
  const [reconstructionTarget, setReconstructionTarget] = useState<{
    inventoryItemId: string;
    warehouseId: string;
    inventoryCode?: string;
    itemName?: string;
    warehouseName?: string;
    timestamp?: string;
  } | null>(null);

  const {
    data: ledgerRes,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['inventory-ledger', search, directionFilter, statusFilter, fromDate, toDate, cursor],
    queryFn: async () => {
      const res = await getInventoryLedgerEntriesServerFn({
        data: {
          search: search || undefined,
          direction: directionFilter === 'ALL' ? undefined : directionFilter,
          stockStatus: statusFilter === 'ALL' ? undefined : (statusFilter as any),
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          cursor: cursor || undefined,
          pageSize: 50,
        },
      });

      if (!cursor) {
        setAccumulatedEntries(res.data);
      } else {
        setAccumulatedEntries((prev) => [...prev, ...res.data]);
      }
      return res;
    },
  });

  const handleRefresh = () => {
    setCursor(undefined);
    refetch();
  };

  const handleFilterChange = () => {
    setCursor(undefined);
    refetch();
  };

  const handleLoadMore = () => {
    if (ledgerRes?.nextCursor) {
      setCursor(ledgerRes.nextCursor);
    }
  };

  const handleReconstructAudit = (entry: InventoryLedgerEntryDTO) => {
    setReconstructionTarget({
      inventoryItemId: entry.inventoryItemId,
      warehouseId: entry.warehouseId,
      inventoryCode: entry.inventoryCode,
      itemName: entry.itemName,
      warehouseName: entry.warehouseName,
      timestamp: entry.transactionDate,
    });
    setIsReconstructionOpen(true);
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
            <Link to={'/inventory/stock' as any} className="hover:underline flex items-center gap-1">
              <ArrowLeft className="h-3.5 w-3.5" />
              Stock Balances
            </Link>
            <span>/</span>
            <span>Perpetual Ledger</span>
          </div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">Perpetual Inventory Ledger</h1>
            <Badge variant="outline" className="border-emerald-600 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40">
              <ShieldCheck className="h-3 w-3 mr-1" />
              Database Immutability Active
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Complete chronological audit trail of all warehouse stock movements with point-in-time reconstruction.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isLoading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-lg border bg-card p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by transaction #, SKU, or item name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleFilterChange()}
              className="pl-9"
            />
          </div>

          <select
            className="h-9 px-3 rounded-md border text-xs bg-background"
            value={directionFilter}
            onChange={(e) => {
              setDirectionFilter(e.target.value as any);
              setCursor(undefined);
            }}
          >
            <option value="ALL">All Directions</option>
            <option value="IN">Inbound (IN)</option>
            <option value="OUT">Outbound (OUT)</option>
          </select>

          <select
            className="h-9 px-3 rounded-md border text-xs bg-background"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCursor(undefined);
            }}
          >
            <option value="ALL">All Statuses</option>
            <option value="AVAILABLE">AVAILABLE</option>
            <option value="IN_TRANSIT">IN TRANSIT</option>
            <option value="QUARANTINED">QUARANTINED</option>
            <option value="DAMAGED">DAMAGED</option>
          </select>

          <div className="flex gap-2">
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setCursor(undefined);
              }}
              title="From Date"
            />
            <Input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setCursor(undefined);
              }}
              title="To Date"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <InventoryLedgerTable
        entries={accumulatedEntries}
        isLoading={isLoading}
        hasMore={!!ledgerRes?.nextCursor}
        onLoadMore={handleLoadMore}
        onReconstructAudit={handleReconstructAudit}
      />

      {/* Historical Reconstruction Dialog */}
      <HistoricalReconstructionDialog
        open={isReconstructionOpen}
        onOpenChange={setIsReconstructionOpen}
        initialItem={reconstructionTarget}
      />
    </div>
  );
}
