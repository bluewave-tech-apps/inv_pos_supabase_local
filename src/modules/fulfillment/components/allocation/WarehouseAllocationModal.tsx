/**
 * Warehouse Stock Allocation Modal
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/allocation/WarehouseAllocationModal
 */

import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation('fulfillment');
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
            {t('components.allocationModal.title', { orderNumber: order.orderNumber })}
          </DialogTitle>
          <DialogDescription>
            {t('components.allocationModal.description')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="warehouse-select">{t('components.allocationModal.warehouseLabel')}</Label>
              <Select
                value={currentWhId}
                onValueChange={(val) => setSelectedWarehouseId(val)}
              >
                <SelectTrigger id="warehouse-select">
                  <SelectValue placeholder={t('components.allocationModal.warehousePlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {warehouses.map((wh) => (
                    <SelectItem key={wh.id} value={wh.id}>
                      <div className="flex items-center justify-between gap-2">
                        <span>{wh.name}</span>
                        {wh.isCentral && (
                          <Badge variant="secondary" className="text-xs">
                            {t('components.allocationModal.centralBadge')}
                          </Badge>
                        )}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="priority-select">{t('components.allocationModal.priorityLabel')}</Label>
              <Select
                value={priority}
                onValueChange={(val: any) => setPriority(val)}
              >
                <SelectTrigger id="priority-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="LOW">{t('priorities.LOW')}</SelectItem>
                  <SelectItem value="NORMAL">{t('priorities.NORMAL')}</SelectItem>
                  <SelectItem value="HIGH">{t('priorities.HIGH')}</SelectItem>
                  <SelectItem value="URGENT">{t('priorities.URGENT')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {selectedWh && (
            <div className="p-3 bg-muted/40 rounded-lg flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>
                  {t('components.allocationModal.branchLabel')}{' '}
                  <strong>{selectedWh.branchName}</strong>
                </span>
              </div>
              <div>
                {selectedWh.canFullyFulfill ? (
                  <Badge variant="default" className="bg-emerald-600 gap-1">
                    <CheckCircle2 className="h-3 w-3" /> {t('components.allocationModal.fullStock')}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="gap-1 text-amber-600">
                    <AlertTriangle className="h-3 w-3" /> {t('components.allocationModal.partialStock')}
                  </Badge>
                )}
              </div>
            </div>
          )}

          <div>
            <Label className="mb-2 block">{t('components.allocationModal.linesLabel')}</Label>
            {hasMultipleWarehouses && matchingLines.length > 0 && (
              <p className="text-xs text-muted-foreground mb-2">
                {t('components.allocationModal.multiWarehouseHint')}
              </p>
            )}
            <div className="rounded-md border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('components.allocationModal.columns.skuItem')}</TableHead>
                    <TableHead>{t('components.allocationModal.columns.warehouse')}</TableHead>
                    <TableHead className="text-end">{t('components.allocationModal.columns.ordered')}</TableHead>
                    <TableHead className="text-end">{t('components.allocationModal.columns.fulfilled')}</TableHead>
                    <TableHead className="text-end">{t('components.allocationModal.columns.allocated')}</TableHead>
                    <TableHead className="text-end">{t('components.allocationModal.columns.toAllocate')}</TableHead>
                    <TableHead className="text-end">{t('components.allocationModal.columns.status')}</TableHead>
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
                        <TableCell className="font-medium" dir="ltr">
                          {line.inventoryCode}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {line.warehouseName}
                        </TableCell>
                        <TableCell className="text-end font-mono">
                          {line.orderedQuantity}
                        </TableCell>
                        <TableCell className="text-end font-mono">
                          {line.fulfilledQuantity}
                        </TableCell>
                        <TableCell className="text-end font-mono">
                          {allocated}
                        </TableCell>
                        <TableCell className="text-end font-mono font-semibold">
                          {remaining}
                        </TableCell>
                        <TableCell className="text-end">
                          <Badge variant="outline">{t('statuses.PENDING_ALLOCATION')}</Badge>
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
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting || !currentWhId}>
              {isSubmitting
                ? t('components.allocationModal.submitting')
                : t('components.allocationModal.confirm')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
