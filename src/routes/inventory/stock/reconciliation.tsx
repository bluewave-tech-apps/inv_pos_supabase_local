/**
 * Stock Reconciliation & Cycle Count Auditing Route View
 * Feature: 007-stock-balance-engine (US8 / T059)
 */

import React, { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Scale,
  RefreshCw,
  Plus,
  ArrowLeft,
  SlidersHorizontal,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  listStockReconciliationsServerFn,
} from '@/modules/inventory/api/stock-reconciliations.server';
import {
  listWarehousesForStockServerFn,
} from '@/modules/inventory/api/stock-transactions.server';
import { StockReconciliationTable } from '@/modules/inventory/components/stock-reconciliation/StockReconciliationTable';
import { StartReconciliationModal } from '@/modules/inventory/components/stock-reconciliation/StartReconciliationModal';
import { DiscrepancyResolutionModal } from '@/modules/inventory/components/stock-reconciliation/DiscrepancyResolutionModal';
import type { ReconciliationDTO } from '@/modules/inventory/types/stock-balance.types';

export const Route = createFileRoute('/inventory/stock/reconciliation')({
  component: StockReconciliationPage,
});

export function StockReconciliationPage() {
  const [warehouseFilter, setWarehouseFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');

  const [isStartOpen, setIsStartOpen] = useState<boolean>(false);
  const [resolutionTarget, setResolutionTarget] = useState<ReconciliationDTO | null>(null);

  const {
    data: reconResponse,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ['stock-reconciliations', warehouseFilter, statusFilter],
    queryFn: () =>
      listStockReconciliationsServerFn({
        data: {
          warehouseId: warehouseFilter || undefined,
          status: statusFilter || undefined,
        },
      }),
  });

  const { data: warehouses = [] } = useQuery<Array<{ id: string; name: string; warehouseCode: string }>>({
    queryKey: ['stock-warehouses-dropdown'],
    queryFn: () => listWarehousesForStockServerFn(),
  });

  const reconciliations = reconResponse?.data ?? [];

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1 text-sm text-muted-foreground">
            <Link
              to={'/inventory/stock' as any}
              className="hover:text-foreground inline-flex items-center"
            >
              <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back to Stock Balances
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">Stock Reconciliation & Audits</h1>
            <Badge variant="outline" className="border-blue-500 text-blue-600 bg-blue-50 dark:bg-blue-950/40">
              <ShieldCheck className="w-3 h-3 mr-1" />
              Non-Locking Mathematical Audit
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Continuous balance-to-ledger discrepancy detection and auditable cycle count reconciliation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          <Button size="sm" onClick={() => setIsStartOpen(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            Start Audit Run
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-3 p-3 bg-muted/40 rounded-lg border">
        <SlidersHorizontal className="w-4 h-4 text-muted-foreground" />
        <span className="text-xs font-medium text-muted-foreground">Filters:</span>

        <select
          className="h-8 px-2.5 rounded-md border text-xs bg-background"
          value={warehouseFilter}
          onChange={(e) => setWarehouseFilter(e.target.value)}
        >
          <option value="">All Warehouses</option>
          {warehouses.map((wh) => (
            <option key={wh.id} value={wh.id}>
              {wh.name} ({wh.warehouseCode})
            </option>
          ))}
        </select>

        <select
          className="h-8 px-2.5 rounded-md border text-xs bg-background"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Audit Statuses</option>
          <option value="BALANCED">BALANCED</option>
          <option value="DISCREPANCY_DETECTED">DISCREPANCY DETECTED</option>
          <option value="RESOLVED">RESOLVED</option>
          <option value="IN_PROGRESS">IN PROGRESS</option>
          <option value="CANCELLED">CANCELLED</option>
        </select>
      </div>

      {/* Reconciliations Table */}
      <StockReconciliationTable
        reconciliations={reconciliations}
        isLoading={isLoading}
        onSelectReconciliation={(recon) => {
          if (recon.status === 'DISCREPANCY_DETECTED') {
            setResolutionTarget(recon);
          }
        }}
        onResolveDiscrepancy={(recon) => setResolutionTarget(recon)}
      />

      {/* Modals */}
      <StartReconciliationModal
        isOpen={isStartOpen}
        onClose={() => setIsStartOpen(false)}
        onSuccess={() => refetch()}
        warehouses={warehouses}
      />

      <DiscrepancyResolutionModal
        isOpen={!!resolutionTarget}
        onClose={() => setResolutionTarget(null)}
        onSuccess={() => refetch()}
        reconciliation={resolutionTarget}
      />
    </div>
  );
}

export default StockReconciliationPage;
