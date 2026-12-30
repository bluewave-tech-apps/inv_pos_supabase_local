/**
 * Create Stock Reservation Modal Component
 * Feature: 007-stock-balance-engine (US4 / T033)
 */

import React, { useState } from 'react';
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
import { AlertCircle, BookmarkPlus, CheckCircle2, Loader2, Plus, Trash2 } from 'lucide-react';
import { createStockReservationServerFn } from '../../api/stock-reservations.server';
import type { ReservationReferenceType } from '../../types/stock-balance.types';

interface ReservationLineState {
  id: string;
  inventoryItemId: string;
  warehouseId: string;
  quantityRequested: string;
}

interface CreateReservationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  warehouses?: Array<{ id: string; name: string; warehouseCode: string }>;
}

export function CreateReservationModal({
  isOpen,
  onClose,
  onSuccess,
  warehouses = [],
}: CreateReservationModalProps) {
  const [referenceType, setReferenceType] = useState<ReservationReferenceType>('POS_ORDER');
  const [referenceId, setReferenceId] = useState<string>('');
  const [defaultWarehouseId, setDefaultWarehouseId] = useState<string>('');
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [lines, setLines] = useState<ReservationLineState[]>([
    {
      id: '1',
      inventoryItemId: '',
      warehouseId: '',
      quantityRequested: '',
    },
  ]);

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        inventoryItemId: '',
        warehouseId: defaultWarehouseId,
        quantityRequested: '',
      },
    ]);
  };

  const removeLine = (id: string) => {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((l) => l.id !== id));
  };

  const updateLine = (id: string, field: keyof ReservationLineState, val: string) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, [field]: val } : l)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const validLines = lines.filter(
      (l) => l.inventoryItemId.trim() && (l.warehouseId || defaultWarehouseId) && parseFloat(l.quantityRequested) > 0
    );

    if (validLines.length === 0) {
      setErrorMessage('At least one item line with warehouse and quantity > 0 is required.');
      return;
    }

    const expiresAt = new Date(Date.now() + durationMinutes * 60 * 1000).toISOString();

    setIsSubmitting(true);
    try {
      const res = await createStockReservationServerFn({
        data: {
          companyId: '1',
          referenceType,
          referenceId: referenceId || undefined,
          expiresAt,
          notes: notes || undefined,
          lines: validLines.map((l) => ({
            inventoryItemId: l.inventoryItemId,
            warehouseId: l.warehouseId || defaultWarehouseId,
            quantityRequested: l.quantityRequested,
          })),
        },
      });

      if (res.id) {
        setSuccessMessage(`Reservation created! #${res.reservationNumber}`);
        setTimeout(() => {
          onSuccess?.();
          onClose();
        }, 1200);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to create stock reservation.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <BookmarkPlus className="w-5 h-5 text-primary" />
            <DialogTitle>Create Stock Reservation</DialogTitle>
          </div>
          <DialogDescription>
            Allocate inventory to an active sales, POS, or transfer order without immediate on-hand deduction.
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="res-ref-type">Reference Type *</Label>
              <select
                id="res-ref-type"
                className="w-full mt-1 px-3 py-2 border rounded-md bg-background text-xs"
                value={referenceType}
                onChange={(e) => setReferenceType(e.target.value as ReservationReferenceType)}
              >
                <option value="POS_ORDER">POS Order</option>
                <option value="SALES_ORDER">Sales Order</option>
                <option value="TRANSFER_ORDER">Transfer Order</option>
                <option value="MANUAL">Manual Hold</option>
              </select>
            </div>

            <div>
              <Label htmlFor="res-ref-id">Reference Number</Label>
              <Input
                id="res-ref-id"
                placeholder="e.g. POS-9821 or SO-2026-001"
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value)}
                className="mt-1 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="res-wh">Default Warehouse</Label>
              <select
                id="res-wh"
                className="w-full mt-1 px-3 py-2 border rounded-md bg-background text-xs"
                value={defaultWarehouseId}
                onChange={(e) => setDefaultWarehouseId(e.target.value)}
              >
                <option value="">Select Warehouse...</option>
                {warehouses.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name} ({wh.warehouseCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="res-dur">Auto-Expire Duration</Label>
              <select
                id="res-dur"
                className="w-full mt-1 px-3 py-2 border rounded-md bg-background text-xs"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(parseInt(e.target.value, 10))}
              >
                <option value={15}>15 Minutes</option>
                <option value={30}>30 Minutes</option>
                <option value={60}>60 Minutes (1 Hour)</option>
                <option value={1440}>24 Hours (1 Day)</option>
                <option value={4320}>72 Hours (3 Days)</option>
              </select>
            </div>
          </div>

          {/* Lines */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <Label>Reservation Lines</Label>
              <Button type="button" variant="outline" size="sm" onClick={addLine} className="h-7 text-xs">
                <Plus className="w-3.5 h-3.5 mr-1" /> Add Item
              </Button>
            </div>

            <div className="border rounded-md divide-y divide-border">
              {lines.map((l) => (
                <div key={l.id} className="p-2.5 flex items-center gap-2">
                  <Input
                    placeholder="Inventory Item ID *"
                    value={l.inventoryItemId}
                    onChange={(e) => updateLine(l.id, 'inventoryItemId', e.target.value)}
                    className="h-8 text-xs flex-1"
                    required
                  />

                  <select
                    className="h-8 px-2 border rounded-md bg-background text-xs w-48"
                    value={l.warehouseId || defaultWarehouseId}
                    onChange={(e) => updateLine(l.id, 'warehouseId', e.target.value)}
                    required
                  >
                    <option value="">Select Wh...</option>
                    {warehouses.map((wh) => (
                      <option key={wh.id} value={wh.id}>
                        {wh.name}
                      </option>
                    ))}
                  </select>

                  <Input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    placeholder="Quantity *"
                    value={l.quantityRequested}
                    onChange={(e) => updateLine(l.id, 'quantityRequested', e.target.value)}
                    className="h-8 text-xs w-28"
                    required
                  />

                  <button
                    type="button"
                    onClick={() => removeLine(l.id)}
                    disabled={lines.length <= 1}
                    className="text-muted-foreground hover:text-red-600 disabled:opacity-30 p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <Label htmlFor="res-notes">Notes</Label>
            <Input
              id="res-notes"
              placeholder="e.g. Layaway hold for VIP customer"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 text-xs"
            />
          </div>

          <DialogFooter className="pt-3">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              Create Reservation
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

