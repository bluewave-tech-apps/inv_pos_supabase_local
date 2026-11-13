/**
 * Batch & Serial Number Entry Modal
 * Feature: 008-purchase-order-receiving
 * @module modules/purchasing/components/receiving/BatchSerialEntryModal
 */

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Barcode, Plus, Trash2, Calendar, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { TrackingItemInput } from '../../schemas/purchase-receipt.schema';
import { DatePicker } from '@/components/ui/date-picker';

interface BatchSerialEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  line: {
    lineIndex: number;
    productName: string;
    sku: string;
    inventoryItemId: string;
    receivedQuantity: string;
    trackingItems: TrackingItemInput[];
  } | null;
  onSave: (lineIndex: number, items: TrackingItemInput[]) => void;
}

export const BatchSerialEntryModal: React.FC<BatchSerialEntryModalProps> = ({
  isOpen,
  onClose,
  line,
  onSave,
}) => {
  const [trackingType, setTrackingType] = useState<'BATCH' | 'SERIAL'>('BATCH');

  // Batch Form State
  const [batchNumber, setBatchNumber] = useState('');
  const [manufactureDate, setManufactureDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');

  // Serial Form State
  const [serialInput, setSerialInput] = useState('');
  const [serialList, setSerialList] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (line) {
      if (line.trackingItems && line.trackingItems.length > 0) {
        const first = line.trackingItems[0];
        setTrackingType(first.trackingType);
        if (first.trackingType === 'BATCH') {
          setBatchNumber(first.batchNumber || '');
          setManufactureDate(first.manufactureDate || '');
          setExpiryDate(first.expiryDate || '');
        } else {
          setSerialList(
            line.trackingItems.map((ti) => ti.serialNumber).filter((s): s is string => Boolean(s))
          );
        }
      } else {
        // Reset defaults
        setBatchNumber(`LOT-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`);
        setManufactureDate(new Date().toISOString().split('T')[0]);
        setExpiryDate('');
        setSerialList([]);
      }
      setError(null);
    }
  }, [line]);

  if (!line) return null;

  const requiredQty = Number(line.receivedQuantity);

  const handleAddSerial = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = serialInput.trim().toUpperCase();
    if (!trimmed) return;

    if (serialList.includes(trimmed)) {
      setError(`Serial number ${trimmed} has already been entered.`);
      return;
    }

    if (serialList.length >= requiredQty) {
      setError(`All ${requiredQty} required serial numbers have already been registered.`);
      return;
    }

    setSerialList([...serialList, trimmed]);
    setSerialInput('');
    setError(null);
  };

  const handleRemoveSerial = (idx: number) => {
    setSerialList(serialList.filter((_, i) => i !== idx));
    setError(null);
  };

  const handleSave = () => {
    setError(null);
    if (!line.inventoryItemId) {
      setError('Inventory Item ID missing for this line.');
      return;
    }

    if (trackingType === 'BATCH') {
      if (!batchNumber.trim()) {
        setError('Batch number is required.');
        return;
      }
      if (expiryDate && expiryDate < new Date().toISOString().split('T')[0]) {
        setError('Batch expiry date cannot be in the past.');
        return;
      }

      onSave(line.lineIndex, [
        {
          inventoryItemId: line.inventoryItemId,
          trackingType: 'BATCH',
          batchNumber: batchNumber.trim(),
          manufactureDate: manufactureDate || undefined,
          expiryDate: expiryDate || undefined,
          quantity: line.receivedQuantity,
        },
      ]);
      onClose();
    } else {
      if (serialList.length !== requiredQty) {
        setError(
          `Registered serial numbers (${serialList.length}) must strictly equal received quantity (${requiredQty}).`
        );
        return;
      }

      const items: TrackingItemInput[] = serialList.map((sn) => ({
        inventoryItemId: line.inventoryItemId,
        trackingType: 'SERIAL',
        serialNumber: sn,
        quantity: '1.0000',
      }));

      onSave(line.lineIndex, items);
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Barcode className="h-5 w-5 text-primary" />
            Batch & Serial Number Tracking
          </DialogTitle>
          <DialogDescription>
            Register manufacturer batch lots or unique serial numbers for inbound inventory.
          </DialogDescription>
        </DialogHeader>

        {/* Item Banner */}
        <div className="p-3 bg-muted/40 rounded-lg flex justify-between items-center text-sm border">
          <div>
            <div className="font-semibold text-foreground">{line.productName}</div>
            <div className="text-xs text-muted-foreground">SKU: {line.sku}</div>
          </div>
          <div className="text-right">
            <div className="text-xs text-muted-foreground">Received Qty</div>
            <div className="font-mono font-bold text-foreground">{line.receivedQuantity}</div>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive rounded-md text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Mode Selector */}
        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            variant={trackingType === 'BATCH' ? 'default' : 'outline'}
            onClick={() => {
              setTrackingType('BATCH');
              setError(null);
            }}
            className="flex-1"
          >
            Batch / Lot Tracking
          </Button>
          <Button
            type="button"
            size="sm"
            variant={trackingType === 'SERIAL' ? 'default' : 'outline'}
            onClick={() => {
              setTrackingType('SERIAL');
              setError(null);
            }}
            className="flex-1"
          >
            Unique Serial Numbers
          </Button>
        </div>

        {/* BATCH TRACKING FORM */}
        {trackingType === 'BATCH' && (
          <div className="space-y-3 pt-2">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">
                Batch / Lot Number *
              </label>
              <Input
                placeholder="e.g. BATCH-2026-A1"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                className="h-9 font-mono text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Manufacture Date
                </label>
                <DatePicker
                  value={manufactureDate}
                  onChange={setManufactureDate}
                  allowClear
                  className="h-9 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Expiry Date
                </label>
                <DatePicker
                  value={expiryDate}
                  onChange={setExpiryDate}
                  allowClear
                  className="h-9 text-xs"
                />
              </div>
            </div>
          </div>
        )}

        {/* SERIAL NUMBER TRACKING FORM */}
        {trackingType === 'SERIAL' && (
          <div className="space-y-3 pt-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-muted-foreground">
                Registered Serials: {serialList.length} / {requiredQty}
              </span>
              {serialList.length === requiredQty ? (
                <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 gap-1 text-[11px]">
                  <CheckCircle2 className="h-3 w-3" /> Complete
                </Badge>
              ) : (
                <Badge variant="outline" className="bg-amber-500/10 text-amber-600 gap-1 text-[11px]">
                  Pending {requiredQty - serialList.length} more
                </Badge>
              )}
            </div>

            <form onSubmit={handleAddSerial} className="flex gap-2">
              <Input
                placeholder="Scan barcode or type serial number..."
                value={serialInput}
                onChange={(e) => setSerialInput(e.target.value)}
                className="h-9 font-mono text-sm"
                disabled={serialList.length >= requiredQty}
              />
              <Button
                type="submit"
                size="sm"
                disabled={!serialInput.trim() || serialList.length >= requiredQty}
                className="gap-1"
              >
                <Plus className="h-4 w-4" /> Add
              </Button>
            </form>

            {/* List of scanned serials */}
            <div className="max-h-48 overflow-y-auto border rounded-md divide-y text-xs">
              {serialList.length === 0 ? (
                <div className="p-4 text-center text-muted-foreground">
                  No serial numbers registered yet. Scan or type above.
                </div>
              ) : (
                serialList.map((sn, idx) => (
                  <div key={idx} className="p-2 flex justify-between items-center hover:bg-muted/30">
                    <span className="font-mono">{idx + 1}. {sn}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                      onClick={() => handleRemoveSerial(idx)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <DialogFooter className="pt-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave}>
            Save Tracking Info
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

