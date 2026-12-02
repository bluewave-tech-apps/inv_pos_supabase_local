/**
 * Warehouse Stock Allocation Modal
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/allocation/WarehouseAllocationModal
 */

import React, { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Warehouse, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import type { AwaitingOrder } from './OrdersAwaitingFulfillmentTable';

export interface WarehouseCandidate {
  id: string;
  name: string;
  branchName: string;
  isCentral: boolean;
  canFullyFulfill: boolean;
}

interface WarehouseAllocationModalProps {
  isOpen: boolean;
  order: AwaitingOrder | null;
  warehouses: WarehouseCandidate[];
  isSubmitting?: boolean;
  onClose: () => void;
  onConfirmAllocation: (params: {
    orderId: string;
    warehouseId: string;
    priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  }) => Promise<void>;
}

export const WarehouseAllocationModal: React.FC<WarehouseAllocationModalProps> = ({
  isOpen,
  order,
  warehouses,
  isSubmitting = false,
  onClose,
  onConfirmAllocation,
}) => {
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('');
  const [priority, setPriority] = useState<'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL');

  const defaultWarehouseId =
    order?.lines.find((l) => (l.remainingToAllocate ?? l.orderedQuantity - l.fulfilledQuantity) > 0)
      ?.warehouseId ||
    warehouses[0]?.id ||
    '';

  useEffect(() => {
    if (isOpen && order) {
      setSelectedWarehouseId(defaultWarehouseId);
    }
  }, [isOpen, order?.id, defaultWarehouseId]);

  if (!order) return null;

  const currentWhId = selectedWarehouseId || defaultWarehouseId;
  const selectedWh = warehouses.find((w) => w.id === currentWhId);
  const matchingLines = order.lines.filter((l) => l.warehouseId === currentWhId);
  const hasMultipleWarehouses = new Set(order.lines.map((l) => l.warehouseId)).size > 1;
  const linesPreview =
    hasMultipleWarehouses && matchingLines.length > 0 ? matchingLines : order.lines;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentWhId) return;

    await onConfirmAllocation({
      orderId: order.id,
      warehouseId: currentWhId,
      priority,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Warehouse className="h-5 w-5 text-primary" />
            Allocate Order: {order.orderNumber}
          </DialogTitle>
          <DialogDescription>
            Select fulfillment warehouse and priority. Stock will be reserved atomically via StockReservationsService.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-select">Fulfillment Warehouse</Label>
              <Select
                value={currentWhId}
                onValueChange={(val) => setSelectedWarehouseId(val)}
              >
                <SelectTrigger id="warehouse-select">
                  <SelectValue placeholder="Select warehouse..." />
                </SelectTrigger>
                <SelectContent>
                  {warehouses.map((wh) => (
                    <SelectItem key={wh.id} value={wh.id}>
                      <div className="flex items-center justify-between gap-2">
                        <span>{wh.name}</span>
                        {wh.isCentral && (
                          <Badge variant="secondary" className="text-xs">
                            Central
                          </Badge>
                        )}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="priority-select">Fulfillment Priority</Label>
              <Select
                value={priority}
                onValueChange={(val: any) => setPriority(val)}
              >
                <SelectTrigger id="priority-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="LOW">Low</SelectItem>
                  <SelectItem value="NORMAL">Normal</SelectItem>
                  <SelectItem value="HIGH">High</SelectItem>
                  <SelectItem value="URGENT">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {selectedWh && (
            <div className="p-3 bg-muted/40 rounded-lg flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>Branch: <strong>{selectedWh.branchName}</strong></span>
              </div>
              <div>
                {selectedWh.canFullyFulfill ? (
                  <Badge variant="default" className="bg-emerald-600 gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Full Stock Available
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="gap-1 text-amber-600">
                    <AlertTriangle className="h-3 w-3" /> Partial Stock (Backorders Created)
                  </Badge>
                )}
              </div>
            </div>
          )}

          <div>
            <Label className="mb-2 block">Order Line Items to Allocate</Label>
            {hasMultipleWarehouses && matchingLines.length > 0 && (
              <p className="text-xs text-muted-foreground mb-2">
                This order spans multiple warehouses. Only lines assigned to the selected warehouse will be included in this fulfillment batch.
              </p>
            )}
            <div className="rounded-md border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>SKU / Item</TableHead>
                    <TableHead>Warehouse</TableHead>
                    <TableHead className="text-right">Ordered</TableHead>
                    <TableHead className="text-right">Fulfilled</TableHead>
                    <TableHead className="text-right">Allocated</TableHead>
                    <TableHead className="text-right">To Allocate</TableHead>
                    <TableHead className="text-right">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {linesPreview.map((line) => {
                    const remaining =
                      line.remainingToAllocate ??
                      Math.max(0, line.orderedQuantity - line.fulfilledQuantity);
                    const allocated = line.allocatedQuantity ?? 0;
                    return (
                      <TableRow key={line.id}>
                        <TableCell className="font-medium">
                          {line.inventoryCode}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {line.warehouseName}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {line.orderedQuantity}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {line.fulfilledQuantity}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {allocated}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold">
                          {remaining}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge variant="outline">Pending Allocation</Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || !currentWhId}>
              {isSubmitting ? 'Allocating & Reserving...' : 'Confirm Allocation'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
