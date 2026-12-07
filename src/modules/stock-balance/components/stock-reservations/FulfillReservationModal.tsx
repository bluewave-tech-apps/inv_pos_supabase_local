/**
 * Fulfill Stock Reservation Modal Dialog Component
 * Feature: 007-stock-balance-engine (US4 / T034)
 */

import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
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
import { AlertCircle, CheckCircle2, Loader2, Send } from 'lucide-react';
import { fulfillStockReservationServerFn } from '../../api/stock-reservations.server';
import type { ReservationRowData } from './StockReservationTable';
import { invalidateStockQueries } from '../../utils/invalidate-stock-queries';

interface FulfillReservationModalProps {
  reservation: ReservationRowData | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function FulfillReservationModal({
  reservation,
  isOpen,
  onClose,
  onSuccess,
}: FulfillReservationModalProps) {
  const queryClient = useQueryClient();
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [fulfillmentNotes, setFulfillmentNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Initialize fulfillment quantities with remaining unfulfilled
  React.useEffect(() => {
    if (reservation?.lines) {
      const initial: Record<string, string> = {};
      for (const line of reservation.lines) {
        const reserved = parseFloat(line.quantityReserved) || 0;
        const fulfilled = parseFloat(line.quantityFulfilled) || 0;
        const released = parseFloat(line.quantityReleased) || 0;
        const remaining = Math.max(0, reserved - fulfilled - released);
        initial[line.id] = remaining.toString();
      }
      setQuantities(initial);
    }
  }, [reservation]);

  if (!reservation) return null;

  const isWorkflowManaged =
    reservation.referenceType === 'SALES_ORDER' || reservation.referenceType === 'FULFILLMENT';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isWorkflowManaged) {
      setErrorMessage(
        'This reservation is managed by the Sales / Warehouse Fulfillment workflow and cannot be fulfilled directly here.'
      );
      return;
    }
    setErrorMessage(null);
    setSuccessMessage(null);

    const linesToFulfill = Object.entries(quantities)
      .filter(([_, qty]) => parseFloat(qty) > 0)
      .map(([lineId, qty]) => ({
        reservationLineId: lineId,
        quantityToFulfill: qty,
      }));

    if (linesToFulfill.length === 0) {
      setErrorMessage('Please specify a fulfillment quantity greater than 0 for at least one line.');
      return;
    }

    setIsSubmitting(true);
    try {
      const idempotencyKey = `idemp-ful-${reservation.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const res = await fulfillStockReservationServerFn({
        data: {
          reservationId: reservation.id,
          idempotencyKey,
          lines: linesToFulfill,
          notes: fulfillmentNotes || undefined,
        },
      });

      if (res.id) {
        await invalidateStockQueries(queryClient);
        setSuccessMessage(`Fulfillment posted! New Status: ${res.status}`);
        setTimeout(() => {
          onSuccess?.();
          onClose();
        }, 1200);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to fulfill reservation.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Send className="w-5 h-5 text-emerald-600" />
            <DialogTitle>Fulfill Stock Reservation</DialogTitle>
          </div>
          <DialogDescription>
            Dispatch physical stock for Reservation{' '}
            <span className="font-mono font-semibold text-foreground">
              #{reservation.reservationNumber}
            </span>
            . Decrements both on-hand and reserved balances.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {errorMessage && (
            <div className="flex items-center gap-2 p-2.5 text-xs text-red-800 bg-red-50 border border-red-200 rounded-md">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="flex items-center gap-2 p-2.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="space-y-3">
            <Label className="text-xs font-semibold">Lines to Fulfill</Label>
            <div className="border rounded-md divide-y divide-border text-xs">
              {reservation.lines?.map((line) => {
                const reserved = parseFloat(line.quantityReserved) || 0;
                const fulfilled = parseFloat(line.quantityFulfilled) || 0;
                const released = parseFloat(line.quantityReleased) || 0;
                const remaining = Math.max(0, reserved - fulfilled - released);

                return (
                  <div key={line.id} className="p-3 flex items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="font-medium font-mono">{line.inventoryCode}</div>
                      <div className="text-muted-foreground text-[11px]">
                        Wh: {line.warehouseName} | Remaining: {remaining.toFixed(2)}
                      </div>
                    </div>

                    <div className="w-32">
                      <Input
                        type="number"
                        step="0.0001"
                        min="0"
                        max={remaining}
                        placeholder="Qty"
                        value={quantities[line.id] ?? ''}
                        onChange={(e) =>
                          setQuantities((prev) => ({ ...prev, [line.id]: e.target.value }))
                        }
                        className="h-8 text-xs text-right"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <Label htmlFor="ful-notes">Fulfillment Dispatch Notes</Label>
            <Input
              id="ful-notes"
              placeholder="e.g. Dispatched with delivery slip #402"
              value={fulfillmentNotes}
              onChange={(e) => setFulfillmentNotes(e.target.value)}
              className="mt-1 text-xs"
            />
          </div>

          <DialogFooter className="pt-3">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || isWorkflowManaged}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              Dispatch & Fulfill
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

