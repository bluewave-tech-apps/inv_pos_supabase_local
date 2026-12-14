/**
 * Fulfill Stock Reservation Modal Dialog Component
 * Feature: 007-stock-balance-engine (US4 / T034)
 */

import React, { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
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
import { formatLocaleNumber } from '@/lib/i18n/format';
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
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [fulfillmentNotes, setFulfillmentNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Initialize fulfillment quantities and reset messages cleanly when opened/closed
  useEffect(() => {
    if (!isOpen) {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setFulfillmentNotes('');
      setErrorMessage(null);
      setSuccessMessage(null);
      setQuantities({});
    } else if (reservation?.lines) {
      setErrorMessage(null);
      setSuccessMessage(null);
      setFulfillmentNotes('');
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
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen, reservation]);

  if (!reservation) return null;

  const isWorkflowManaged =
    reservation.referenceType === 'SALES_ORDER' || reservation.referenceType === 'FULFILLMENT';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isWorkflowManaged) {
      setErrorMessage(
        t(
          'stockBalance.reservations.fulfillModal.errorWorkflowManaged',
          'This reservation is managed by the Sales / Warehouse Fulfillment workflow and cannot be fulfilled directly here.'
        )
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
      setErrorMessage(
        t(
          'stockBalance.reservations.fulfillModal.errorNoQty',
          'Please specify a fulfillment quantity greater than 0 for at least one line.'
        )
      );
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
        setSuccessMessage(
          t('stockBalance.reservations.fulfillModal.successToast', {
            status: t(`stockBalance.reservations.statuses.${res.status}`, res.status),
          })
        );
        closeTimerRef.current = setTimeout(() => {
          onSuccess?.();
          onClose();
        }, 1200);
      }
    } catch (err: any) {
      setErrorMessage(
        err?.message ||
          t('stockBalance.reservations.fulfillModal.errorFailed', 'Failed to fulfill reservation.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isSubmitting && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Send className="w-5 h-5 text-emerald-600" />
            <DialogTitle>
              {t('stockBalance.reservations.fulfillModal.title', 'Fulfill Stock Reservation')}
            </DialogTitle>
          </div>
          <DialogDescription>
            {t(
              'stockBalance.reservations.fulfillModal.descriptionBefore',
              'Dispatch physical stock for Reservation'
            )}{' '}
            <span className="font-mono font-semibold text-foreground">
              #{reservation.reservationNumber}
            </span>
            .{' '}
            {t(
              'stockBalance.reservations.fulfillModal.descriptionAfter',
              'Decrements both on-hand and reserved balances.'
            )}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {errorMessage && (
            <div className="flex items-center gap-2 p-2.5 text-xs text-red-800 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 rounded-md">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="flex items-center gap-2 p-2.5 text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 rounded-md">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          <div className="space-y-3">
            <Label className="text-xs font-semibold">
              {t('stockBalance.reservations.fulfillModal.linesLabel', 'Lines to Fulfill')}
            </Label>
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
                        {t('stockBalance.reservations.fulfillModal.warehouseRemaining', {
                          warehouse: line.warehouseName,
                          remaining: formatLocaleNumber(remaining, i18n.language, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          }),
                        })}
                      </div>
                    </div>

                    <div className="w-32">
                      <Input
                        type="number"
                        step="0.0001"
                        min="0"
                        max={remaining}
                        placeholder={t('stockBalance.reservations.fulfillModal.qtyPlaceholder', 'Qty')}
                        value={quantities[line.id] ?? ''}
                        onChange={(e) =>
                          setQuantities((prev) => ({ ...prev, [line.id]: e.target.value }))
                        }
                        dir="ltr"
                        className="h-8 text-xs text-end"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <Label htmlFor="ful-notes">
              {t('stockBalance.reservations.fulfillModal.notesLabel', 'Fulfillment Dispatch Notes')}
            </Label>
            <Input
              id="ful-notes"
              placeholder={t(
                'stockBalance.reservations.fulfillModal.notesPlaceholder',
                'e.g. Dispatched with delivery slip #402'
              )}
              value={fulfillmentNotes}
              onChange={(e) => setFulfillmentNotes(e.target.value)}
              className="mt-1 text-xs"
            />
          </div>

          <DialogFooter className="pt-3">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('stockBalance.reservations.fulfillModal.cancel', 'Cancel')}
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || isWorkflowManaged}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 me-1.5 animate-spin" />}
              {t('stockBalance.reservations.fulfillModal.submit', 'Dispatch & Fulfill')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

