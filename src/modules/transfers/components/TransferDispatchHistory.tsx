/**
 * Multi-Shipment Partial Dispatch History & Close Remaining Balance Component
 * Feature: 011-inventory-transfers (US6: T051)
 */

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Truck, Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { closeRemainingTransferBalanceFn } from '../api/transfer-requests.api';

export interface TransferDispatchHistoryProps {
  companyId: string;
  transferId: string;
  actorEmployeeId: string;
  dispatches: any[];
  items: any[];
}

export const TransferDispatchHistory: React.FC<TransferDispatchHistoryProps> = ({
  companyId,
  transferId,
  actorEmployeeId,
  dispatches,
  items,
}) => {
  const queryClient = useQueryClient();
  const [closureReason, setClosureReason] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const hasRemainingToDispatch = items.some(
    (item) =>
      Number(item.quantityApproved) -
        Number(item.quantityDispatched) -
        Number(item.quantityCancelled) >
      0
  );

  const closeBalanceMutation = useMutation({
    mutationFn: () =>
      closeRemainingTransferBalanceFn({
        data: {
          companyId,
          transferId,
          actorEmployeeId,
          closureReason:
            closureReason.trim() || 'Closed unfulfilled remaining transfer balance',
        },
      }),
    onSuccess: () => {
      setFeedback({
        type: 'success',
        message:
          'Remaining un-dispatched balance closed and source warehouse reservations released.',
      });
      setClosureReason('');
      queryClient.invalidateQueries({ queryKey: ['transfers'] });
      queryClient.invalidateQueries({ queryKey: ['stock-balances'] });
      queryClient.invalidateQueries({ queryKey: ['in-transit-shipments'] });
    },
    onError: (err: Error) => {
      setFeedback({ type: 'error', message: err.message });
    },
  });

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Truck className="h-5 w-5 text-indigo-600" />
          <h3 className="text-base font-bold text-slate-900">
            Cumulative Dispatch Shipments ({dispatches.length})
          </h3>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-lg border p-3 text-xs ${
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

      {dispatches.length === 0 ? (
        <p className="text-xs text-muted-foreground">No outbound dispatches recorded yet.</p>
      ) : (
        <div className="space-y-2.5">
          {dispatches.map((dsp: any) => (
            <div
              key={dsp.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-slate-900">{dsp.dispatchNumber}</span>
                  <Badge variant="outline">{dsp.status}</Badge>
                </div>
                <p className="mt-1 text-slate-600">
                  Carrier: {dsp.carrierName || 'Internal Fleet'} • Driver: {dsp.driverName || '—'} •
                  Plate: <span className="font-mono">{dsp.vehiclePlateNumber || '—'}</span>
                </p>
              </div>
              <div className="text-right text-muted-foreground">
                <div>{new Date(dsp.dispatchedAt).toLocaleString()}</div>
                {dsp.trackingNumber && (
                  <div className="font-mono text-indigo-600">Tracking: {dsp.trackingNumber}</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {hasRemainingToDispatch && dispatches.length > 0 && (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
            <Lock className="h-4 w-4 text-amber-600" />
            <span>Close Remaining Un-Dispatched Balance & Release Source Reservations</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="Reason for closing remaining unfulfilled balance (min 5 chars)..."
              value={closureReason}
              onChange={(e) => setClosureReason(e.target.value)}
              className="flex-1 bg-white text-xs"
            />
            <Button
              size="sm"
              variant="outline"
              disabled={closeBalanceMutation.isPending || closureReason.trim().length < 5}
              onClick={() => closeBalanceMutation.mutate()}
              className="border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
            >
              {closeBalanceMutation.isPending ? 'Closing...' : 'Close Remaining Balance'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

