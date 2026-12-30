/**
 * Destination Receiving, Inspection & Stock Intake Workspace
 * Feature: 011-inventory-transfers (US5: T046)
 */

import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  PackageCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  Barcode,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { getTransferDetailFn } from '../api/transfer-requests.api';
import { postTransferReceiptFn, listReceiptsByTransferFn } from '../api/transfer-receipts.api';
import { useTransferReceivingStore } from '../stores/transfer-receiving.store';
import { TransferDamageModal } from './TransferDamageModal';

export interface TransferReceivingWorkspaceProps {
  companyId: string;
  transferId: string;
  actorEmployeeId: string;
}

export const TransferReceivingWorkspace: React.FC<TransferReceivingWorkspaceProps> = ({
  companyId,
  transferId,
  actorEmployeeId,
}) => {
  const queryClient = useQueryClient();
  const {
    lines,
    notes,
    isFinalReceiptForShipment,
    initializeLines,
    updateLine,
    setNotes,
    setIsFinalReceiptForShipment,
  } = useTransferReceivingStore();

  const [activeDamageItemId, setActiveDamageItemId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const { data: transfer, isLoading } = useQuery({
    queryKey: ['transfers', 'detail', companyId, transferId],
    queryFn: () => getTransferDetailFn({ data: { companyId, transferId } }),
  });

  const { data: receipts = [] } = useQuery({
    queryKey: ['transfers', 'receipts', companyId, transferId],
    queryFn: () => listReceiptsByTransferFn({ data: { companyId, transferId } }),
  });

  useEffect(() => {
    const trf = transfer as any;
    if (trf && trf.items) {
      const firstDispatch = (trf.dispatches ?? [])[0];
      initializeLines(
        String(trf.id),
        firstDispatch ? String(firstDispatch.id) : null,
        trf.items.map((item: any) => {
          const inTransit = Math.max(
            0,
            Number(item.quantityDispatched) -
              Number(item.quantityReceivedGood) -
              Number(item.quantityReceivedDamaged) -
              Number(item.quantityReconciledLoss)
          );
          return {
            transferItemId: String(item.id),
            defaultGoodQty: inTransit.toFixed(4),
          };
        })
      );
    }
  }, [transfer, initializeLines]);

  const receiptMutation = useMutation({
    mutationFn: () => {
      const linePayloads = Object.values(lines).map((line) => ({
        transferItemId: line.transferItemId,
        quantityReceivedGood: line.quantityReceivedGood || '0.0000',
        quantityReceivedDamaged: line.quantityReceivedDamaged || '0.0000',
        quantityShortageDeclared: line.quantityShortageDeclared || '0.0000',
        barcodeScanned: line.barcodeScanned || null,
        damageReason: line.damageReason || null,
        damagePhotoUrls: line.damagePhotoUrls.length > 0 ? line.damagePhotoUrls : null,
        notes: line.notes || null,
      }));

      return postTransferReceiptFn({
        data: {
          companyId,
          transferId,
          receivedByEmployeeId: actorEmployeeId,
          notes: notes || null,
          isFinalReceiptForShipment,
          idempotencyKey: `RCV-${transferId}-${Date.now()}`,
          lines: linePayloads,
        },
      });
    },
    onSuccess: (res: any) => {
      const excCount = (res.exceptions ?? []).length;
      setFeedback({
        type: 'success',
        message: `Receipt ${res.receipt.receiptNumber} posted. ${
          excCount > 0
            ? `${excCount} discrepancy investigation case(s) opened automatically.`
            : 'All received stock placed in destination warehouse.'
        }`,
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
      <div className="p-6 text-sm text-muted-foreground">Loading destination receiving workspace...</div>
    );
  }

  const trf = transfer as any;
  if (!trf) {
    return <div className="p-6 text-sm text-rose-600">Transfer not found.</div>;
  }

  const items: any[] = trf.items ?? [];
  const activeDamageItem = items.find((i) => String(i.id) === activeDamageItemId);
  const activeDamageDraft = activeDamageItemId ? lines[activeDamageItemId] : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <PackageCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                Destination Receiving & Inspection: {trf.transferNumber}
              </h2>
              <Badge variant="outline">{trf.status}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Virtual Transit Warehouse (WH-TRANSIT-VIRTUAL) → {trf.destinationWarehouse?.name}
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
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Receiving Inspection Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-700">
            Inbound Line Inspection (Good vs. Damaged Quarantine vs. Missing Shortage)
          </h3>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isFinalReceiptForShipment}
              onChange={(e) => setIsFinalReceiptForShipment(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Declare any remaining unreceived quantity on this shipment as Transit Shortage
          </label>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-2.5">SKU / Product</th>
                <th className="px-4 py-2.5 text-right">Dispatched</th>
                <th className="px-4 py-2.5 text-right">In-Transit</th>
                <th className="px-4 py-2.5">Scan Barcode</th>
                <th className="px-4 py-2.5 text-right">Good Qty</th>
                <th className="px-4 py-2.5 text-right">Damaged Qty</th>
                <th className="px-4 py-2.5 text-right">Shortage Qty</th>
                <th className="px-4 py-2.5 text-center">Quarantine Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => {
                const itemId = String(item.id);
                const draft = lines[itemId];
                const inTransit = Math.max(
                  0,
                  Number(item.quantityDispatched) -
                    Number(item.quantityReceivedGood) -
                    Number(item.quantityReceivedDamaged) -
                    Number(item.quantityReconciledLoss)
                );
                const damagedQty = Number(draft?.quantityReceivedDamaged ?? 0);

                return (
                  <tr key={itemId}>
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-slate-900">
                        {item.inventoryItem?.inventoryCode ?? `ITEM-${item.inventoryItemId}`}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {item.inventoryItem?.productVariant?.product?.name ?? ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {Number(item.quantityDispatched).toFixed(4)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-indigo-700">
                      {inTransit.toFixed(4)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="relative">
                        <Barcode className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                        <Input
                          placeholder="Scan barcode"
                          className="pl-8 font-mono text-xs w-36"
                          value={draft?.barcodeScanned ?? ''}
                          onChange={(e) =>
                            updateLine(itemId, { barcodeScanned: e.target.value })
                          }
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Input
                        type="number"
                        step="0.0001"
                        min="0"
                        className="ml-auto w-28 text-right font-mono border-emerald-300"
                        value={draft?.quantityReceivedGood ?? '0.0000'}
                        onChange={(e) =>
                          updateLine(itemId, { quantityReceivedGood: e.target.value })
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Input
                        type="number"
                        step="0.0001"
                        min="0"
                        className="ml-auto w-28 text-right font-mono border-amber-300"
                        value={draft?.quantityReceivedDamaged ?? '0.0000'}
                        onChange={(e) =>
                          updateLine(itemId, { quantityReceivedDamaged: e.target.value })
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Input
                        type="number"
                        step="0.0001"
                        min="0"
                        className="ml-auto w-28 text-right font-mono border-rose-300"
                        value={draft?.quantityShortageDeclared ?? '0.0000'}
                        onChange={(e) =>
                          updateLine(itemId, { quantityShortageDeclared: e.target.value })
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      {damagedQty > 0 ? (
                        <Button
                          type="button"
                          size="sm"
                          variant={draft?.damageReason ? 'outline' : 'default'}
                          className={
                            draft?.damageReason
                              ? 'border-emerald-300 text-emerald-700 text-xs'
                              : 'bg-amber-600 hover:bg-amber-700 text-white text-xs gap-1'
                          }
                          onClick={() => setActiveDamageItemId(itemId)}
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                          {draft?.damageReason
                            ? `Evidence Attached (${draft.damagePhotoUrls.length})`
                            : 'Attach Evidence *'}
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">No Damage</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <div className="flex-1 min-w-[260px]">
            <Input
              placeholder="Receiving inspection notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <Button
            onClick={() => receiptMutation.mutate()}
            disabled={receiptMutation.isPending}
            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <PackageCheck className="h-4 w-4" />
            {receiptMutation.isPending
              ? 'Posting Atomic Receipt...'
              : 'Post Destination Receipt & Intake'}
          </Button>
        </div>
      </div>

      {/* Previous Receipts History */}
      {(receipts as any[]).length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-800">
            Posted Destination Receipts ({(receipts as any[]).length})
          </h3>
          <div className="space-y-2">
            {(receipts as any[]).map((rcv: any) => (
              <div
                key={rcv.id}
                className="flex flex-wrap items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-4 py-2.5 text-xs"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-slate-900">{rcv.receiptNumber}</span>
                  <Badge variant="outline">{rcv.status}</Badge>
                  <span className="text-muted-foreground">
                    Dispatch: {rcv.dispatch?.dispatchNumber ?? `#${rcv.dispatchId}`}
                  </span>
                </div>
                <span className="text-muted-foreground">
                  Received: {new Date(rcv.receivedAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Damage Evidence Modal */}
      {activeDamageItem && activeDamageDraft && (
        <TransferDamageModal
          open={Boolean(activeDamageItemId)}
          onOpenChange={(open) => {
            if (!open) setActiveDamageItemId(null);
          }}
          inventoryCode={
            activeDamageItem.inventoryItem?.inventoryCode ??
            `ITEM-${activeDamageItem.inventoryItemId}`
          }
          productName={activeDamageItem.inventoryItem?.productVariant?.product?.name}
          quantityDamaged={activeDamageDraft.quantityReceivedDamaged}
          initialReason={activeDamageDraft.damageReason}
          initialPhotoUrls={activeDamageDraft.damagePhotoUrls}
          onSaveDamageDetails={({ damageReason, damagePhotoUrls }) => {
            updateLine(String(activeDamageItem.id), {
              damageReason,
              damagePhotoUrls,
            });
          }}
        />
      )}
    </div>
  );
};

