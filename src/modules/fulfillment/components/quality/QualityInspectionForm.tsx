/**
 * Quality Inspection Audit Form Modal
 * Feature: 020-fulfillment-shipment-management
 * @module modules/fulfillment/components/quality/QualityInspectionForm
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
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ShieldCheck, CheckCircle2 } from 'lucide-react';
import type { FulfillmentDTO } from '../../types/fulfillment.types';

interface QualityInspectionFormProps {
  isOpen: boolean;
  fulfillment: FulfillmentDTO | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmitInspection: (items: Array<{
    fulfillmentLineId: string;
    checkedQuantity: number;
    passedQuantity: number;
    failedQuantity: number;
    failureReasonCode?: string;
    defectDescription?: string;
  }>) => Promise<void>;
}

export const QualityInspectionForm: React.FC<QualityInspectionFormProps> = ({
  isOpen,
  fulfillment,
  isSubmitting = false,
  onClose,
  onSubmitInspection,
}) => {
  const { t } = useTranslation('fulfillment');
  const [itemAuditState, setItemAuditState] = useState<
    Record<
      string,
      {
        checked: number;
        passed: number;
        failed: number;
        reasonCode: string;
        defectDesc: string;
      }
    >
  >({});

  useEffect(() => {
    if (!fulfillment) {
      setItemAuditState({});
      return;
    }
    const initial: Record<
      string,
      { checked: number; passed: number; failed: number; reasonCode: string; defectDesc: string }
    > = {};
    fulfillment.lines.forEach((l) => {
      initial[l.id] = {
        checked: l.pickedQuantity,
        passed: l.pickedQuantity,
        failed: 0,
        reasonCode: '',
        defectDesc: '',
      };
    });
    setItemAuditState(initial);
  }, [fulfillment?.id, isOpen]);

  if (!fulfillment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = fulfillment.lines.map((l) => {
      const state = itemAuditState[l.id] || {
        checked: l.pickedQuantity,
        passed: l.pickedQuantity,
        failed: 0,
        reasonCode: '',
        defectDesc: '',
      };
      return {
        fulfillmentLineId: l.id,
        checkedQuantity: state.checked,
        passedQuantity: state.passed,
        failedQuantity: state.failed,
        failureReasonCode: state.reasonCode || undefined,
        defectDescription: state.defectDesc || undefined,
      };
    });

    await onSubmitInspection(payload);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            {t('components.qualityForm.title', {
              fulfillmentNumber: fulfillment.fulfillmentNumber,
            })}
          </DialogTitle>
          <DialogDescription>
            {t('components.qualityForm.description')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-md border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('components.qualityForm.columns.itemProduct')}</TableHead>
                  <TableHead className="text-end">{t('components.qualityForm.columns.picked')}</TableHead>
                  <TableHead className="text-end">{t('components.qualityForm.columns.checked')}</TableHead>
                  <TableHead className="text-end">{t('components.qualityForm.columns.passed')}</TableHead>
                  <TableHead className="text-end">{t('components.qualityForm.columns.failed')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fulfillment.lines.map((line) => {
                  const state = itemAuditState[line.id] || {
                    checked: line.pickedQuantity,
                    passed: line.pickedQuantity,
                    failed: 0,
                    reasonCode: '',
                    defectDesc: '',
                  };

                  return (
                    <TableRow key={line.id}>
                      <TableCell className="font-semibold text-primary">
                        {line.productName ||
                          line.sku ||
                          t('common.itemFallback', { id: line.inventoryItemId })}
                      </TableCell>
                      <TableCell className="text-end font-medium">
                        {line.pickedQuantity}
                      </TableCell>
                      <TableCell className="text-end">
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          max={line.pickedQuantity}
                          className="w-20 text-end h-8 ms-auto font-mono"
                          value={state.checked}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setItemAuditState((prev) => ({
                              ...prev,
                              [line.id]: {
                                ...prev[line.id],
                                checked: val,
                                passed: Math.max(0, val - prev[line.id].failed),
                              },
                            }));
                          }}
                        />
                      </TableCell>
                      <TableCell className="text-end">
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          max={state.checked}
                          className="w-20 text-end h-8 ms-auto font-mono text-emerald-600 font-semibold"
                          value={state.passed}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setItemAuditState((prev) => ({
                              ...prev,
                              [line.id]: {
                                ...prev[line.id],
                                passed: val,
                                failed: Math.max(0, prev[line.id].checked - val),
                              },
                            }));
                          }}
                        />
                      </TableCell>
                      <TableCell className="text-end">
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          max={state.checked}
                          className="w-20 text-end h-8 ms-auto font-mono text-destructive font-semibold"
                          value={state.failed}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setItemAuditState((prev) => ({
                              ...prev,
                              [line.id]: {
                                ...prev[line.id],
                                failed: val,
                                passed: Math.max(0, prev[line.id].checked - val),
                              },
                            }));
                          }}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={isSubmitting} className="gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              {isSubmitting
                ? t('components.qualityForm.submitting')
                : t('components.qualityForm.submitBtn')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
