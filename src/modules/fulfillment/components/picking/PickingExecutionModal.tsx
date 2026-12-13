/**
 * Warehouse Picking Execution Modal
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/picking/PickingExecutionModal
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { BarcodeSerialScanner } from './BarcodeSerialScanner';
import { ClipboardCheck, CheckCircle2, AlertTriangle, MapPin, Layers } from 'lucide-react';
import type { PickingTaskDTO } from '../../types/fulfillment.types';

interface PickingExecutionModalProps {
  isOpen: boolean;
  task: PickingTaskDTO | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onConfirmTask: (items: Array<{
    pickingTaskItemId: string;
    pickedQuantity: number;
    shortageQuantity?: number;
    damagedQuantity?: number;
    serialNumbers?: string[];
  }>) => Promise<void>;
  onReportDamaged?: (params: {
    pickingTaskItemId: string;
    damagedQuantity: number;
    defectDescription: string;
  }) => Promise<void>;
}

export const PickingExecutionModal: React.FC<PickingExecutionModalProps> = ({
  isOpen,
  task,
  isSubmitting = false,
  onClose,
  onConfirmTask,
  onReportDamaged,
}) => {
  const { t } = useTranslation('fulfillment');
  // Local state for picked quantities and serials per item
  const [itemState, setItemState] = useState<
    Record<
      string,
      {
        picked: number;
        shortage: number;
        damaged: number;
        serials: string[];
      }
    >
  >({});

  const [activeItemId, setActiveItemId] = useState<string>('');

  useEffect(() => {
    if (!task) {
      setItemState({});
      setActiveItemId('');
      return;
    }
    const initial: Record<
      string,
      { picked: number; shortage: number; damaged: number; serials: string[] }
    > = {};
    task.items.forEach((item) => {
      initial[item.id] = {
        picked: item.pickedQuantity || item.requestedQuantity,
        shortage: item.shortageQuantity || 0,
        damaged: item.damagedQuantity || 0,
        serials: item.serials || [],
      };
    });
    setItemState(initial);
    setActiveItemId(task.items[0]?.id || '');
  }, [task?.id, isOpen]);

  if (!task) return null;

  const activeItem = task.items.find((i) => i.id === activeItemId);

  const handleScanSerial = (serial: string) => {
    if (!activeItemId) return;
    setItemState((prev) => {
      const current = prev[activeItemId] || { picked: 0, shortage: 0, damaged: 0, serials: [] };
      if (current.serials.includes(serial)) return prev;
      const updatedSerials = [...current.serials, serial];
      return {
        ...prev,
        [activeItemId]: {
          ...current,
          serials: updatedSerials,
          picked: Math.max(current.picked, updatedSerials.length),
        },
      };
    });
  };

  const handleRemoveSerial = (serial: string) => {
    if (!activeItemId) return;
    setItemState((prev) => {
      const current = prev[activeItemId];
      if (!current) return prev;
      return {
        ...prev,
        [activeItemId]: {
          ...current,
          serials: current.serials.filter((s) => s !== serial),
        },
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = task.items.map((item) => {
      const state = itemState[item.id] || { picked: 0, shortage: 0, damaged: 0, serials: [] };
      return {
        pickingTaskItemId: item.id,
        pickedQuantity: state.picked,
        shortageQuantity: state.shortage,
        damagedQuantity: state.damaged,
        serialNumbers: state.serials,
      };
    });

    await onConfirmTask(payload);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            {t('components.pickingModal.title', { taskNumber: task.taskNumber })}
          </DialogTitle>
          <DialogDescription>
            {t('components.pickingModal.description')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-md border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('components.pickingModal.columns.itemSku')}</TableHead>
                  <TableHead>{t('components.pickingModal.columns.locationBin')}</TableHead>
                  <TableHead className="text-end">{t('components.pickingModal.columns.reqQty')}</TableHead>
                  <TableHead className="text-end">{t('components.pickingModal.columns.pickedQty')}</TableHead>
                  <TableHead className="text-end">{t('components.pickingModal.columns.shortage')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {task.items.map((item) => {
                  const state = itemState[item.id] || { picked: 0, shortage: 0, damaged: 0, serials: [] };
                  const isSelected = item.id === activeItemId;

                  return (
                    <TableRow
                      key={item.id}
                      className={`cursor-pointer ${isSelected ? 'bg-muted/70 font-medium' : 'hover:bg-muted/40'}`}
                      onClick={() => setActiveItemId(item.id)}
                    >
                      <TableCell>
                        <div className="font-semibold text-primary">{item.productName}</div>
                        {item.batchNumber && (
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Layers className="h-3 w-3" />{' '}
                            {t('components.pickingModal.batchPrefix', { batch: item.batchNumber })}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1 text-sm">
                          <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>
                            {item.locationCode || t('components.pickingModal.generalFloor')}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-end font-medium">{item.requestedQuantity}</TableCell>
                      <TableCell className="text-end">
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          max={item.requestedQuantity}
                          className="w-20 text-end h-8 ms-auto font-mono"
                          value={state.picked}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setItemState((prev) => ({
                              ...prev,
                              [item.id]: {
                                ...prev[item.id],
                                picked: val,
                                shortage: Math.max(0, item.requestedQuantity - val),
                              },
                            }));
                          }}
                        />
                      </TableCell>
                      <TableCell className="text-end text-muted-foreground">
                        {state.shortage > 0 ? (
                          <Badge variant="destructive" className="text-xs">
                            -{state.shortage}
                          </Badge>
                        ) : (
                          <span className="text-xs text-emerald-600 font-medium">0</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {activeItem && (
            <div className="p-4 border rounded-lg bg-muted/20 space-y-3">
              <div className="flex justify-between items-center">
                <span className="font-semibold text-sm">
                  {t('components.pickingModal.scanningTitle', {
                    productName: activeItem.productName,
                  })}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t('components.pickingModal.locationLabel', {
                    location: activeItem.locationCode || t('components.pickingModal.generalFloor'),
                  })}
                </span>
              </div>

              <BarcodeSerialScanner
                onScan={handleScanSerial}
                scannedSerials={itemState[activeItem.id]?.serials || []}
                onRemoveSerial={handleRemoveSerial}
                targetQuantity={activeItem.requestedQuantity}
              />
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting} className="gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              {isSubmitting
                ? t('components.pickingModal.submitting')
                : t('components.pickingModal.completeBtn')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
