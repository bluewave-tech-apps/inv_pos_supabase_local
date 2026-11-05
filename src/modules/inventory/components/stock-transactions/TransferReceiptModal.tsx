/**
 * Inter-Warehouse Transfer Receipt & Damage Inspection Modal
 * Feature: 007-stock-balance-engine (US6 / T046)
 */

import React, { useState } from 'react';
import { PackageCheck, AlertTriangle, AlertCircle, CheckCircle2, Loader2, Trash2, Plus } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { postTransferReceiptServerFn } from '../../api/stock-transactions.server';

interface ReceiptLineState {
  id: string;
  inventoryItemId: string;
  quantityReceivedIntact: string;
  quantityDamaged: string;
  destinationLocationId: string;
  damageNotes: string;
}

interface TransferReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialDispatchTx?: {
    id: string;
    transactionNumber: string;
    destinationWarehouseId?: string;
    destinationWarehouseName?: string;
  } | null;
  warehouses?: Array<{ id: string; name: string; warehouseCode: string }>;
}

export function TransferReceiptModal({
  isOpen,
  onClose,
  onSuccess,
  initialDispatchTx,
  warehouses = [],
}: TransferReceiptModalProps) {
  const [dispatchTransactionId, setDispatchTransactionId] = useState<string>(
    initialDispatchTx?.id || ''
  );
  const [destinationWarehouseId, setDestinationWarehouseId] = useState<string>(
    initialDispatchTx?.destinationWarehouseId || ''
  );
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [lines, setLines] = useState<ReceiptLineState[]>([
    {
      id: '1',
      inventoryItemId: '',
      quantityReceivedIntact: '',
      quantityDamaged: '0',
      destinationLocationId: '',
      damageNotes: '',
    },
  ]);

  const handleAddLine = () => {
    setLines((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        inventoryItemId: '',
        quantityReceivedIntact: '',
        quantityDamaged: '0',
        destinationLocationId: '',
        damageNotes: '',
      },
    ]);
  };

  const handleRemoveLine = (id: string) => {
    if (lines.length === 1) return;
    setLines((prev) => prev.filter((l) => l.id !== id));
  };

  const handleLineChange = (id: string, field: keyof ReceiptLineState, value: string) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, [field]: value } : l)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const txId = dispatchTransactionId || initialDispatchTx?.id;
    if (!txId) {
      setErrorMessage('Dispatch transaction ID is required.');
      return;
    }
    if (!destinationWarehouseId) {
      setErrorMessage('Please select the receiving destination warehouse.');
      return;
    }

    const validLines = lines.filter(
      (l) => l.inventoryItemId && (parseFloat(l.quantityReceivedIntact || '0') > 0 || parseFloat(l.quantityDamaged || '0') > 0)
    );

    if (validLines.length === 0) {
      setErrorMessage('Please specify at least one item line with intact or damaged quantities.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await postTransferReceiptServerFn({
        data: {
          dispatchTransactionId: txId,
          destinationWarehouseId,
          notes: notes || undefined,
          lines: validLines.map((l) => ({
            inventoryItemId: l.inventoryItemId,
            quantityReceivedIntact: l.quantityReceivedIntact || '0',
            quantityDamaged: l.quantityDamaged || '0',
            destinationLocationId: l.destinationLocationId || undefined,
            damageNotes: l.damageNotes || undefined,
          })),
        },
      });

      setSuccessMessage(`Transfer Receipt ${result.transactionNumber} confirmed and stock allocated!`);
      setTimeout(() => {
        onSuccess?.();
        onClose();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to record transfer receipt');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <PackageCheck className="w-5 h-5 text-emerald-600" />
            <DialogTitle>Confirm Inter-Warehouse Transfer Receipt</DialogTitle>
          </div>
          <DialogDescription>
            Inspect goods arriving from in-transit, confirm intact quantities, and itemize any transit damage.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 flex-1 overflow-y-auto pr-1">
          {errorMessage && (
            <div className="p-3 bg-destructive/10 text-destructive text-sm rounded-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 text-sm rounded-md flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="tx-id">Dispatch Transaction # or ID *</Label>
              <Input
                id="tx-id"
                placeholder="e.g. TD-12345678-101"
                value={initialDispatchTx?.transactionNumber || dispatchTransactionId}
                onChange={(e) => setDispatchTransactionId(e.target.value)}
                disabled={!!initialDispatchTx?.id}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="dest-wh">Receiving Warehouse *</Label>
              <select
                id="dest-wh"
                className="w-full h-9 px-3 rounded-md border text-sm bg-background"
                value={destinationWarehouseId}
                onChange={(e) => setDestinationWarehouseId(e.target.value)}
                required
              >
                <option value="">Select receiving warehouse...</option>
                {warehouses.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name} ({wh.warehouseCode})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="receipt-notes">Inspection Notes</Label>
            <Input
              id="receipt-notes"
              placeholder="e.g. Shipment received in good condition / 2 units damaged"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {/* Receipt Lines */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold">Received Items ({lines.length})</Label>
              <Button type="button" variant="outline" size="sm" onClick={handleAddLine}>
                <Plus className="w-3.5 h-3.5 mr-1" />
                Add Item
              </Button>
            </div>

            <div className="space-y-2 border rounded-md p-2 bg-muted/20">
              {lines.map((line, idx) => (
                <div key={line.id} className="grid grid-cols-12 gap-2 items-center text-xs">
                  <div className="col-span-1 text-center font-mono text-muted-foreground">
                    #{idx + 1}
                  </div>
                  <div className="col-span-3">
                    <Input
                      placeholder="Item ID *"
                      value={line.inventoryItemId}
                      onChange={(e) => handleLineChange(line.id, 'inventoryItemId', e.target.value)}
                      className="h-8 text-xs"
                      required
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      step="0.0001"
                      min="0"
                      placeholder="Intact Qty"
                      value={line.quantityReceivedIntact}
                      onChange={(e) => handleLineChange(line.id, 'quantityReceivedIntact', e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      type="number"
                      step="0.0001"
                      min="0"
                      placeholder="Damaged Qty"
                      value={line.quantityDamaged}
                      onChange={(e) => handleLineChange(line.id, 'quantityDamaged', e.target.value)}
                      className="h-8 text-xs text-rose-600 font-semibold"
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      placeholder="Damage reason / notes"
                      value={line.damageNotes}
                      onChange={(e) => handleLineChange(line.id, 'damageNotes', e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="col-span-1 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive"
                      disabled={lines.length === 1}
                      onClick={() => handleRemoveLine(line.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} className="bg-emerald-600 hover:bg-emerald-700 text-white">
              {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Confirm Receipt
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

