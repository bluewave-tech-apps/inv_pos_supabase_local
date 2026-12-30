/**
 * Opening Stock Balance Initialization Wizard Modal
 * Feature: 007-stock-balance-engine (US1 / T014)
 */

import React, { useState } from 'react';
import { Plus, Trash2, PackagePlus, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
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
import { postOpeningStockServerFn } from '../../api/stock-transactions.server';
import type { StockStatus } from '../../types/stock-balance.types';

interface OpeningStockLineState {
  id: string;
  inventoryItemId: string;
  inventoryCode: string;
  locationId: string;
  stockStatus: StockStatus;
  quantity: string;
  unitCost: string;
  notes: string;
}

interface OpeningStockModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  warehouses?: Array<{ id: string; name: string; warehouseCode: string }>;
}

export function OpeningStockModal({
  isOpen,
  onClose,
  onSuccess,
  warehouses = [],
}: OpeningStockModalProps) {
  const [warehouseId, setWarehouseId] = useState<string>('');
  const [generalNotes, setGeneralNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [lines, setLines] = useState<OpeningStockLineState[]>([
    {
      id: '1',
      inventoryItemId: '',
      inventoryCode: '',
      locationId: '',
      stockStatus: 'AVAILABLE',
      quantity: '',
      unitCost: '',
      notes: '',
    },
  ]);

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        inventoryItemId: '',
        inventoryCode: '',
        locationId: '',
        stockStatus: 'AVAILABLE',
        quantity: '',
        unitCost: '',
        notes: '',
      },
    ]);
  };

  const removeLine = (id: string) => {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((l) => l.id !== id));
  };

  const updateLine = (id: string, field: keyof OpeningStockLineState, value: string) => {
    setLines((prev) =>
      prev.map((l) => (l.id === id ? { ...l, [field]: value } : l))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!warehouseId) {
      setErrorMessage('Please select a target warehouse.');
      return;
    }

    const validLines = lines.filter(
      (l) => l.inventoryItemId.trim() && parseFloat(l.quantity) > 0
    );

    if (validLines.length === 0) {
      setErrorMessage('At least one line item with valid Item ID and quantity > 0 is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await postOpeningStockServerFn({
        data: {
          companyId: '1', // fallback, tenant context handles authoritative company
          warehouseId,
          notes: generalNotes || 'Opening balance baseline onboarding',
          lines: validLines.map((l) => ({
            inventoryItemId: l.inventoryItemId,
            locationId: l.locationId || undefined,
            stockStatus: l.stockStatus,
            quantity: l.quantity,
            unitCost: l.unitCost || undefined,
            notes: l.notes || undefined,
          })),
        },
      });

      if (res.success) {
        setSuccessMessage(`Posted successfully! Transaction #${res.transactionNumber}`);
        setTimeout(() => {
          onSuccess?.();
          onClose();
        }, 1500);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to post opening stock balance.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <PackagePlus className="w-6 h-6 text-primary" />
            <DialogTitle>Opening Stock Balance Onboarding</DialogTitle>
          </div>
          <DialogDescription>
            Record verified baseline on-hand stock quantities for warehouses and bins. Creates immutable ledger entries.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {errorMessage && (
            <div className="flex items-center gap-2 p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="flex items-center gap-2 p-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md">
              <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Header configuration */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="warehouse-select">Warehouse *</Label>
              <select
                id="warehouse-select"
                className="w-full mt-1.5 px-3 py-2 border rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                required
              >
                <option value="">Select Target Warehouse...</option>
                {warehouses.map((wh) => (
                  <option key={wh.id} value={wh.id}>
                    {wh.name} ({wh.warehouseCode})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="general-notes">Transaction Notes</Label>
              <Input
                id="general-notes"
                placeholder="e.g. FY2026 ERP Migration Initial Stock Count"
                value={generalNotes}
                onChange={(e) => setGeneralNotes(e.target.value)}
                className="mt-1.5"
              />
            </div>
          </div>

          {/* Multi-line items table */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold">Inventory Line Items</h4>
              <Button type="button" variant="outline" size="sm" onClick={addLine}>
                <Plus className="w-4 h-4 mr-1" />
                Add Item
              </Button>
            </div>

            <div className="border rounded-md overflow-hidden">
              <table className="w-full text-start text-sm">
                <thead className="bg-muted text-muted-foreground text-xs uppercase font-medium">
                  <tr>
                    <th className="p-2.5">Item ID *</th>
                    <th className="p-2.5">Location ID</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5 w-28">Quantity *</th>
                    <th className="p-2.5 w-28">Unit Cost</th>
                    <th className="p-2.5">Notes</th>
                    <th className="p-2.5 w-12 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {lines.map((line, idx) => (
                    <tr key={line.id} className="hover:bg-muted/30">
                      <td className="p-2">
                        <Input
                          placeholder="Inventory Item ID"
                          value={line.inventoryItemId}
                          onChange={(e) => updateLine(line.id, 'inventoryItemId', e.target.value)}
                          required
                          className="h-8 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <Input
                          placeholder="Optional Bin/Loc"
                          value={line.locationId}
                          onChange={(e) => updateLine(line.id, 'locationId', e.target.value)}
                          className="h-8 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <select
                          className="w-full h-8 px-2 border rounded-md bg-background text-xs"
                          value={line.stockStatus}
                          onChange={(e) =>
                            updateLine(line.id, 'stockStatus', e.target.value as StockStatus)
                          }
                        >
                          <option value="AVAILABLE">AVAILABLE</option>
                          <option value="QUARANTINED">QUARANTINED</option>
                          <option value="DAMAGED">DAMAGED</option>
                          <option value="BLOCKED">BLOCKED</option>
                        </select>
                      </td>
                      <td className="p-2">
                        <Input
                          type="number"
                          step="0.0001"
                          min="0.0001"
                          placeholder="100.0000"
                          value={line.quantity}
                          onChange={(e) => updateLine(line.id, 'quantity', e.target.value)}
                          required
                          className="h-8 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <Input
                          type="number"
                          step="0.0001"
                          min="0"
                          placeholder="0.0000"
                          value={line.unitCost}
                          onChange={(e) => updateLine(line.id, 'unitCost', e.target.value)}
                          className="h-8 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <Input
                          placeholder="Line notes..."
                          value={line.notes}
                          onChange={(e) => updateLine(line.id, 'notes', e.target.value)}
                          className="h-8 text-xs"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeLine(line.id)}
                          disabled={lines.length <= 1}
                          className="text-muted-foreground hover:text-red-600 disabled:opacity-30"
                          title="Remove Line"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <DialogFooter className="flex justify-between items-center sm:justify-between pt-4 border-t">
            <div className="text-xs text-muted-foreground">
              Total lines: <span className="font-semibold">{lines.length}</span>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Post Opening Balance
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

