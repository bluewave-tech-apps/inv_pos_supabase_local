/**
 * Inter-Warehouse Transfer Dispatch Wizard Modal
 * Feature: 007-stock-balance-engine (US6 / T045)
 */

import React, { useState } from 'react';
import { Plus, Trash2, ArrowRightLeft, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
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
import { postTransferDispatchServerFn } from '../../api/stock-transactions.server';

interface DispatchLineState {
  id: string;
  inventoryItemId: string;
  inventoryCode: string;
  quantity: string;
  originLocationId: string;
  notes: string;
}

interface TransferDispatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  warehouses?: Array<{ id: string; name: string; warehouseCode: string }>;
}

export function TransferDispatchModal({
  isOpen,
  onClose,
  onSuccess,
  warehouses = [],
}: TransferDispatchModalProps) {
  const [originWarehouseId, setOriginWarehouseId] = useState<string>('');
  const [destinationWarehouseId, setDestinationWarehouseId] = useState<string>('');
  const [referenceId, setReferenceId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [lines, setLines] = useState<DispatchLineState[]>([
    {
      id: '1',
      inventoryItemId: '',
      inventoryCode: '',
      quantity: '',
      originLocationId: '',
      notes: '',
    },
  ]);

  const handleAddLine = () => {
    setLines((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        inventoryItemId: '',
        inventoryCode: '',
        quantity: '',
        originLocationId: '',
        notes: '',
      },
    ]);
  };

  const handleRemoveLine = (id: string) => {
    if (lines.length === 1) return;
    setLines((prev) => prev.filter((l) => l.id !== id));
  };

  const handleLineChange = (id: string, field: keyof DispatchLineState, value: string) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        if (field === 'inventoryCode') {
          return { ...l, inventoryCode: value, inventoryItemId: value };
        }
        return { ...l, [field]: value };
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!originWarehouseId) {
      setErrorMessage('Please select an origin warehouse.');
      return;
    }
    if (!destinationWarehouseId) {
      setErrorMessage('Please select a destination warehouse.');
      return;
    }
    if (originWarehouseId === destinationWarehouseId) {
      setErrorMessage('Origin and Destination warehouses cannot be identical.');
      return;
    }

    const validLines = lines.filter((l) => l.inventoryItemId && parseFloat(l.quantity) > 0);
    if (validLines.length === 0) {
      setErrorMessage('Please specify at least one valid item line with positive quantity.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await postTransferDispatchServerFn({
        data: {
          originWarehouseId,
          destinationWarehouseId,
          referenceType: 'TRANSFER_ORDER',
          referenceId: referenceId || undefined,
          notes: notes || undefined,
          lines: validLines.map((l) => ({
            inventoryItemId: l.inventoryItemId,
            quantity: l.quantity,
            originLocationId: l.originLocationId || undefined,
            notes: l.notes || undefined,
          })),
        },
      });

      setSuccessMessage(`Transfer Dispatch ${result.transactionNumber} posted successfully!`);
      setTimeout(() => {
        onSuccess?.();
        onClose();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to dispatch inter-warehouse transfer');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90dvh] flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-primary" />
            <DialogTitle>Dispatch Inter-Warehouse Stock Transfer</DialogTitle>
          </div>
          <DialogDescription>
            Dispatch stock from an origin warehouse and stage into destination in-transit inventory.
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

          {/* Warehouse Selection */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="origin-wh">Origin Warehouse (Dispatched From) *</Label>
              <select
                id="origin-wh"
                className="w-full h-9 px-3 rounded-md border text-sm bg-background"
                value={originWarehouseId}
                onChange={(e) => setOriginWarehouseId(e.target.value)}
                required
              >
                <option value="">Select origin warehouse...</option>
                {warehouses.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name} ({wh.warehouseCode})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="dest-wh">Destination Warehouse (In-Transit To) *</Label>
              <select
                id="dest-wh"
                className="w-full h-9 px-3 rounded-md border text-sm bg-background"
                value={destinationWarehouseId}
                onChange={(e) => setDestinationWarehouseId(e.target.value)}
                required
              >
                <option value="">Select destination warehouse...</option>
                {warehouses
                  .filter((wh) => wh.id !== originWarehouseId)
                  .map((wh) => (
                    <option key={wh.id} value={wh.id}>
                      {wh.name} ({wh.warehouseCode})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="ref-id">Transfer Order / Ref #</Label>
              <Input
                id="ref-id"
                placeholder="e.g. TO-2026-0042"
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="notes">Dispatch Notes</Label>
              <Input
                id="notes"
                placeholder="Driver, seal #, or route notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold">Items to Dispatch ({lines.length})</Label>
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
                  <div className="col-span-5">
                    <Input
                      placeholder="Inventory Item ID *"
                      value={line.inventoryCode}
                      onChange={(e) => handleLineChange(line.id, 'inventoryCode', e.target.value)}
                      className="h-8 text-xs"
                      required
                    />
                  </div>
                  <div className="col-span-3">
                    <Input
                      type="number"
                      step="0.0001"
                      min="0.0001"
                      placeholder="Qty *"
                      value={line.quantity}
                      onChange={(e) => handleLineChange(line.id, 'quantity', e.target.value)}
                      className="h-8 text-xs"
                      required
                    />
                  </div>
                  <div className="col-span-2">
                    <Input
                      placeholder="Origin Bin (opt)"
                      value={line.originLocationId}
                      onChange={(e) => handleLineChange(line.id, 'originLocationId', e.target.value)}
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
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Confirm Dispatch
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

