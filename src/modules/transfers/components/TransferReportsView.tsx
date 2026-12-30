/**
 * Transfer Movement, Discrepancy & In-Transit Aging SLA Reports View
 * Feature: 011-inventory-transfers (US10: T073)
 */

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  getInTransitAgingReportFn,
  getTransferMovementReportFn,
  getTransferDashboardKpisFn,
} from '../api/transfer-reports.api';

export interface TransferReportsViewProps {
  companyId: string;
  canViewCost?: boolean;
}

export const TransferReportsView: React.FC<TransferReportsViewProps> = ({
  companyId,
  canViewCost = true,
}) => {
  const [onlyOverdue, setOnlyOverdue] = useState(false);

  const kpiQuery = useQuery({
    queryKey: ['transfers', 'reports', 'kpis', companyId, canViewCost],
    queryFn: () => getTransferDashboardKpisFn({ data: { companyId, canViewCost } }),
  });

  const agingQuery = useQuery({
    queryKey: ['transfers', 'reports', 'aging', companyId, canViewCost, onlyOverdue],
    queryFn: () =>
      getInTransitAgingReportFn({ data: { companyId, canViewCost, onlyOverdue } }),
  });

  const movementQuery = useQuery({
    queryKey: ['transfers', 'reports', 'movements', companyId, canViewCost],
    queryFn: () => getTransferMovementReportFn({ data: { companyId, canViewCost } }),
  });

  const kpis = kpiQuery.data;
  const agingRows = agingQuery.data ?? [];
  const movementRows = movementQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <BarChart3 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              In-Transit Aging SLA & Transfer Movement Analytics
            </h1>
            <p className="text-xs text-muted-foreground">
              Real-time custody tracking across Singleton Virtual Transit Warehouse
              (WH-TRANSIT-VIRTUAL).
            </p>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      {kpis && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-muted-foreground">Active In-Transit Units</p>
            <p className="mt-1 font-mono text-2xl font-bold text-indigo-600">
              {kpis.totalActiveInTransitUnits}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-muted-foreground">Overdue SLA Shipments</p>
            <p className="mt-1 font-mono text-2xl font-bold text-rose-600">
              {kpis.overdueInTransitCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-muted-foreground">Open Investigations</p>
            <p className="mt-1 font-mono text-2xl font-bold text-amber-600">
              {kpis.openInvestigationCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium text-muted-foreground">In-Transit Financial Valuation</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-700">
              {kpis.totalActiveInTransitValuation ?? 'Restricted'}
            </p>
          </div>
        </div>
      )}

      {/* In-Transit Aging Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              In-Transit Aging & SLA Overdue Report ({agingRows.length})
            </h2>
          </div>
          <Button
            size="sm"
            variant={onlyOverdue ? 'default' : 'outline'}
            onClick={() => setOnlyOverdue((v) => !v)}
          >
            {onlyOverdue ? 'Showing Overdue Only' : 'Filter Overdue SLA Only'}
          </Button>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Transfer #</th>
                <th className="px-4 py-2.5">Route</th>
                <th className="px-4 py-2.5 text-right">Aging (Hours)</th>
                <th className="px-4 py-2.5">SLA Status</th>
                <th className="px-4 py-2.5 text-right">Outstanding In-Transit</th>
                {canViewCost && <th className="px-4 py-2.5 text-right">Transit Valuation</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {agingRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">
                    No active in-transit transfers match the current filter.
                  </td>
                </tr>
              ) : (
                agingRows.map((row) => (
                  <tr key={row.transferId}>
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      {row.transferNumber}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.sourceWarehouseName} → {row.destinationWarehouseName}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {row.agingHours.toFixed(1)}h / {row.slaHours}h
                    </td>
                    <td className="px-4 py-3">
                      {row.isOverdue ? (
                        <Badge className="bg-rose-100 text-rose-800 gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          OVERDUE SLA
                        </Badge>
                      ) : (
                        <Badge className="bg-emerald-100 text-emerald-800 gap-1">
                          <CheckCircle2 className="h-3 w-3" />
                          WITHIN SLA
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-indigo-700">
                      {row.outstandingQuantityInTransit}
                    </td>
                    {canViewCost && (
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-800">
                        {row.inTransitValuation ?? '—'}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Movement Summary Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          Transfer Movement & Reconciliation Summary ({movementRows.length})
        </h2>
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Transfer #</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Origin → Destination</th>
                <th className="px-4 py-2.5 text-right">Lines</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movementRows.slice(0, 25).map((m) => (
                <tr key={m.transferId}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                    {m.transferNumber}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge variant="outline">{m.status}</Badge>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">
                    {m.sourceWarehouseName} → {m.destinationWarehouseName}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">{m.items.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

