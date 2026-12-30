/**
 * Comprehensive Transfer Lifecycle Detail View
 * Feature: 011-inventory-transfers (US7: T056)
 */

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  ArrowRightLeft,
  Package,
  Truck,
  PackageCheck,
  ShieldAlert,
  Ban,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { getTransferDetailFn } from '../api/transfer-requests.api';
import { TransferOutstandingTransitCard } from './TransferOutstandingTransitCard';
import { TransferDispatchHistory } from './TransferDispatchHistory';
import { TransferTimeline } from './TransferTimeline';
import { TransferCancelDialog } from './TransferCancelDialog';

export interface TransferDetailViewProps {
  companyId: string;
  transferId: string;
  actorEmployeeId: string;
}

export const TransferDetailView: React.FC<TransferDetailViewProps> = ({
  companyId,
  transferId,
  actorEmployeeId,
}) => {
  const [cancelOpen, setCancelOpen] = useState(false);

  const { data: transfer, isLoading } = useQuery({
    queryKey: ['transfers', 'detail', companyId, transferId],
    queryFn: () => getTransferDetailFn({ data: { companyId, transferId } }),
  });

  if (isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading transfer details...</div>;
  }

  const trf = transfer as any;
  if (!trf) {
    return <div className="p-6 text-sm text-rose-600">Transfer not found.</div>;
  }

  const items: any[] = trf.items ?? [];
  const dispatches: any[] = trf.dispatches ?? [];
  const exceptions: any[] = trf.exceptions ?? [];
  const statusHistory: any[] = trf.statusHistory ?? [];

  const canCancel =
    dispatches.length === 0 &&
    !['CANCELLED', 'COMPLETED', 'REJECTED'].includes(trf.status);

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <ArrowRightLeft className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">{trf.transferNumber}</h1>
              <Badge variant="outline">{trf.status}</Badge>
              <Badge className="bg-slate-100 text-slate-800">{trf.priority}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {trf.sourceWarehouse?.name} → WH-TRANSIT-VIRTUAL → {trf.destinationWarehouse?.name}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/inventory/transfers/picking/$transferId"
            params={{ transferId: String(trf.id) }}
          >
            <Button variant="outline" size="sm" className="gap-1.5">
              <Package className="h-4 w-4 text-indigo-600" />
              Picking Slip
            </Button>
          </Link>

          <Link
            to="/inventory/transfers/dispatch/$transferId"
            params={{ transferId: String(trf.id) }}
          >
            <Button variant="outline" size="sm" className="gap-1.5">
              <Truck className="h-4 w-4 text-indigo-600" />
              Dispatch Shipment
            </Button>
          </Link>

          <Link
            to="/inventory/transfers/receive/$transferId"
            params={{ transferId: String(trf.id) }}
          >
            <Button variant="outline" size="sm" className="gap-1.5">
              <PackageCheck className="h-4 w-4 text-emerald-600" />
              Receive & Inspect
            </Button>
          </Link>

          {canCancel && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-rose-200 text-rose-600 hover:bg-rose-50"
              onClick={() => setCancelOpen(true)}
            >
              <Ban className="h-4 w-4" />
              Cancel Transfer
            </Button>
          )}
        </div>
      </div>

      {/* Outstanding In-Transit Custody Breakdown */}
      <TransferOutstandingTransitCard items={items} />

      {/* Open Discrepancy & Shortage Investigations */}
      {exceptions.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-amber-900">
            <ShieldAlert className="h-5 w-5 text-amber-600" />
            <h3 className="text-base font-bold">
              Active Discrepancy & Shortage Investigations ({exceptions.length})
            </h3>
          </div>
          <div className="space-y-2">
            {exceptions.map((exc: any) => (
              <div
                key={exc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono font-bold text-slate-900">
                    {exc.exceptionNumber}
                  </span>
                  <Badge className="bg-amber-100 text-amber-900">{exc.category}</Badge>
                  <Badge variant="outline">{exc.status}</Badge>
                  <span className="text-slate-600">
                    Discrepancy: <strong className="font-mono">{Number(exc.quantityDiscrepancy).toFixed(4)}</strong>
                  </span>
                </div>
                <Link
                  to="/inventory/transfers/exceptions/$exceptionId"
                  params={{ exceptionId: String(exc.id) }}
                >
                  <Button size="sm" variant="outline" className="text-xs">
                    Open Investigation Workspace
                  </Button>
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Multi-Shipment Dispatch History & Close Remaining Balance */}
      <TransferDispatchHistory
        companyId={companyId}
        transferId={String(trf.id)}
        actorEmployeeId={actorEmployeeId}
        dispatches={dispatches}
        items={items}
      />

      {/* Immutable Audit Timeline */}
      <TransferTimeline statusHistory={statusHistory} />

      <TransferCancelDialog
        isOpen={cancelOpen}
        onClose={() => setCancelOpen(false)}
        companyId={companyId}
        transferId={String(trf.id)}
        transferNumber={trf.transferNumber}
        actorEmployeeId={actorEmployeeId}
      />
    </div>
  );
};
