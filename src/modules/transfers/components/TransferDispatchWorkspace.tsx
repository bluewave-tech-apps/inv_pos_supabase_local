/**
 * Transfer Dispatch Posting Workspace
 * Feature: 011-inventory-transfers (US4: T038)
 */

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Truck, Send, CheckCircle2, AlertCircle, PackageCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { getTransferDetailFn } from '../api/transfer-requests.api';
import { postTransferDispatchFn, listDispatchesByTransferFn } from '../api/transfer-dispatches.api';
import { TransferDispatchDocument } from './TransferDispatchDocument';

export interface TransferDispatchWorkspaceProps {
  companyId: string;
  transferId: string;
  actorEmployeeId: string;
}

export const TransferDispatchWorkspace: React.FC<TransferDispatchWorkspaceProps> = ({
  companyId,
  transferId,
  actorEmployeeId,
}) => {
  const queryClient = useQueryClient();

  const [carrierName, setCarrierName] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [vehiclePlateNumber, setVehiclePlateNumber] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [lineQuantities, setLineQuantities] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const { data: transfer, isLoading } = useQuery({
    queryKey: ['transfers', 'detail', companyId, transferId],
    queryFn: () => getTransferDetailFn({ data: { companyId, transferId } }),
  });

  const { data: dispatches = [] } = useQuery({
    queryKey: ['transfers', 'dispatches', companyId, transferId],
    queryFn: () => listDispatchesByTransferFn({ data: { companyId, transferId } }),
  });

  const dispatchMutation = useMutation({
    mutationFn: () => {
      const items = ((transfer as any)?.items ?? []) as any[];
      const lines = items
        .map((item) => {
          const remaining = Math.max(
            0,
            Number(item.quantityApproved) -
              Number(item.quantityDispatched) -
              Number(item.quantityCancelled)
          );
          const qtyStr = lineQuantities[item.id] ?? remaining.toFixed(4);
          return {
            transferItemId: String(item.id),
            quantityDispatched: qtyStr,
          };
        })
        .filter((l) => Number(l.quantityDispatched) > 0);

      if (lines.length === 0) {
        throw new Error('At least one line must have a positive dispatch quantity.');
      }

      return postTransferDispatchFn({
        data: {
          companyId,
          transferId,
          dispatchedByEmployeeId: actorEmployeeId,
          carrierName: carrierName || null,
          driverName: driverName || null,
          driverPhone: driverPhone || null,
          vehiclePlateNumber: vehiclePlateNumber || null,
          trackingNumber: trackingNumber || null,
          notes: notes || null,
          idempotencyKey: `DSP-${transferId}-${Date.now()}`,
          lines,
        },
      });
    },
    onSuccess: (res: any) => {
      setFeedback({
        type: 'success',
        message: `Dispatch ${res.dispatch.dispatchNumber} posted atomically to Virtual Transit Warehouse (WH-TRANSIT-VIRTUAL).`,
      });
      queryClient.invalidateQueries({ queryKey: ['transfers'] });
      queryClient.invalidateQueries({ queryKey: ['stock-balances'] });
      queryClient.invalidateQueries({ queryKey: ['in-transit-shipments'] });
    },
    onError: (err: Error) => {
      setFeedback({ type: 'error', message: err.message });
    },
  });

  if (isLoading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">Loading transfer dispatch workspace...</div>
    );
  }

  const trf = transfer as any;
  if (!trf) {
    return <div className="p-6 text-sm text-rose-600">Transfer not found.</div>;
  }

  const items: any[] = trf.items ?? [];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Truck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                Outbound Dispatch: {trf.transferNumber}
              </h2>
              <Badge variant="outline">{trf.status}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {trf.sourceWarehouse?.name} → Virtual Transit Warehouse (WH-TRANSIT-VIRTUAL) →{' '}
              {trf.destinationWarehouse?.name}
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border p-3.5 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Carrier & Shipment Form */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-700">
          1. Carrier, Vehicle & Manifest Metadata
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Carrier Name</label>
            <Input
              placeholder="e.g., Internal Fleet / DHL Supply Chain"
              value={carrierName}
              onChange={(e) => setCarrierName(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Driver Name</label>
            <Input
              placeholder="Full name of driver"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Driver Phone</label>
            <Input
              placeholder="+20 10..."
              value={driverPhone}
              onChange={(e) => setDriverPhone(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Vehicle Plate Number
            </label>
            <Input
              placeholder="e.g., CAI-4921"
              value={vehiclePlateNumber}
              onChange={(e) => setVehiclePlateNumber(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Tracking / Waybill #
            </label>
            <Input
              placeholder="Waybill or seal number"
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Dispatch Notes</label>
            <Input
              placeholder="Seal numbers, dock notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        {/* Line Items to Dispatch */}
        <div className="pt-2">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-700">
            2. Line Quantities to Dispatch
          </h3>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">SKU / Product</th>
                  <th className="px-4 py-2.5 text-right">Approved</th>
                  <th className="px-4 py-2.5 text-right">Picked</th>
                  <th className="px-4 py-2.5 text-right">Already Dispatched</th>
                  <th className="px-4 py-2.5 text-right">Remaining</th>
                  <th className="px-4 py-2.5 text-right">Dispatch Now</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const remaining = Math.max(
                    0,
                    Number(item.quantityApproved) -
                      Number(item.quantityDispatched) -
                      Number(item.quantityCancelled)
                  );
                  const currentVal = lineQuantities[item.id] ?? remaining.toFixed(4);
                  return (
                    <tr key={item.id}>
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-slate-900">
                          {item.inventoryItem?.inventoryCode ?? `ITEM-${item.inventoryItemId}`}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {item.inventoryItem?.productVariant?.product?.name ?? ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {Number(item.quantityApproved).toFixed(4)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-indigo-700">
                        {Number(item.quantityPicked).toFixed(4)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-600">
                        {Number(item.quantityDispatched).toFixed(4)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-amber-700">
                        {remaining.toFixed(4)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Input
                          type="number"
                          step="0.0001"
                          min="0"
                          max={remaining}
                          disabled={remaining <= 0}
                          className="ml-auto w-32 text-right font-mono"
                          value={currentVal}
                          onChange={(e) =>
                            setLineQuantities((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <Button
            onClick={() => dispatchMutation.mutate()}
            disabled={dispatchMutation.isPending}
            className="gap-2 bg-indigo-600 hover:bg-indigo-700"
          >
            <Send className="h-4 w-4" />
            {dispatchMutation.isPending
              ? 'Posting Atomic Dispatch...'
              : 'Post Dispatch to Virtual Transit Warehouse'}
          </Button>
        </div>
      </div>

      {/* Posted Dispatches & Printable Manifests */}
      {(dispatches as any[]).length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-5 w-5 text-emerald-600" />
            <h3 className="text-base font-bold text-slate-900">
              Posted Dispatch Shipments ({(dispatches as any[]).length})
            </h3>
          </div>
          {(dispatches as any[]).map((dsp: any) => (
            <TransferDispatchDocument
              key={dsp.id}
              transferNumber={trf.transferNumber}
              dispatchNumber={dsp.dispatchNumber}
              manifestNumber={dsp.manifestNumber}
              dispatchedAt={dsp.dispatchedAt}
              sourceWarehouseName={trf.sourceWarehouse?.name ?? 'Source Warehouse'}
              destinationWarehouseName={trf.destinationWarehouse?.name ?? 'Destination Warehouse'}
              carrierName={dsp.carrierName}
              driverName={dsp.driverName}
              driverPhone={dsp.driverPhone}
              vehiclePlateNumber={dsp.vehiclePlateNumber}
              trackingNumber={dsp.trackingNumber}
              dispatchedByName={
                dsp.dispatchedBy
                  ? `${dsp.dispatchedBy.firstName} ${dsp.dispatchedBy.lastName}`
                  : undefined
              }
              notes={dsp.notes}
              items={(dsp.items ?? []).map((di: any) => ({
                id: String(di.id),
                inventoryCode: di.inventoryItem?.inventoryCode ?? `ITEM-${di.inventoryItemId}`,
                batchNumber: di.batch?.batchNumber ?? null,
                quantityDispatched: String(di.quantityDispatched),
                unitCost: String(di.unitCost),
                serialNumbers: di.serialNumbers ?? null,
              }))}
            />
          ))}
        </div>
      )}
    </div>
  );
};

