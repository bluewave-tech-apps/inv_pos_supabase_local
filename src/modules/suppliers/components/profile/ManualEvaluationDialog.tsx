/**
 * Manual Supplier Performance Evaluation Dialog
 * Feature: 009-supplier-management (US8: T075)
 * @module modules/suppliers/components/profile/ManualEvaluationDialog
 */

import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Plus, Trash2, AlertCircle, Award } from 'lucide-react';
import { createManualEvaluationServerFn } from '../../api/supplier-evaluations.api';
import type { EvaluationCategory } from '../../types/supplier.types';
import { DatePicker } from '@/components/ui/date-picker';
import { formatLocaleNumber } from '@/lib/i18n/format';

interface EvaluationItemRowState {
  id: string;
  criterionName: string;
  category: EvaluationCategory;
  weightPercent: string;
  targetScore: string;
  actualScore: string;
  commentary: string;
}

interface ManualEvaluationDialogProps {
  supplierId: string;
  isOpen: boolean;
  onClose: () => void;
}

const EVALUATION_CATEGORIES: EvaluationCategory[] = [
  'DELIVERY',
  'QUALITY',
  'FULFILLMENT',
  'PRICING',
  'SERVICE',
];

function getDefaultEvaluationDates(): { periodStart: string; periodEnd: string } {
  const today = new Date();
  const ninetyDaysAgo = new Date(today);
  ninetyDaysAgo.setDate(today.getDate() - 90);
  return {
    periodStart: ninetyDaysAgo.toISOString().split('T')[0],
    periodEnd: today.toISOString().split('T')[0],
  };
}

export const ManualEvaluationDialog: React.FC<ManualEvaluationDialogProps> = ({
  supplierId,
  isOpen,
  onClose,
}) => {
  const { t, i18n } = useTranslation('suppliers');
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<EvaluationItemRowState[]>([]);

  useEffect(() => {
    if (isOpen) {
      const dates = getDefaultEvaluationDates();
      setErrorMsg(null);
      setPeriodStart(dates.periodStart);
      setPeriodEnd(dates.periodEnd);
      setNotes('');
      setItems([
        {
          id: '1',
          criterionName: t('evaluation.scorecard.onTimeDelivery'),
          category: 'DELIVERY',
          weightPercent: '30',
          targetScore: '100',
          actualScore: '90',
          commentary: '',
        },
        {
          id: '2',
          criterionName: t('evaluation.scorecard.qualityAcceptance'),
          category: 'QUALITY',
          weightPercent: '30',
          targetScore: '100',
          actualScore: '95',
          commentary: '',
        },
        {
          id: '3',
          criterionName: t('evaluation.scorecard.orderFulfillment'),
          category: 'FULFILLMENT',
          weightPercent: '20',
          targetScore: '100',
          actualScore: '90',
          commentary: '',
        },
        {
          id: '4',
          criterionName: t('evaluation.scorecard.priceCompetitiveness'),
          category: 'PRICING',
          weightPercent: '10',
          targetScore: '100',
          actualScore: '85',
          commentary: '',
        },
        {
          id: '5',
          criterionName: t('enums.evaluationCategory.SERVICE'),
          category: 'SERVICE',
          weightPercent: '10',
          targetScore: '100',
          actualScore: '90',
          commentary: '',
        },
      ]);
    }
  }, [isOpen, t]);

  // Calculate total weight and projected score
  let totalWeight = 0;
  let projectedScore = 0;

  for (const item of items) {
    const w = parseFloat(item.weightPercent) || 0;
    const a = parseFloat(item.actualScore) || 0;
    totalWeight += w;
    projectedScore += (a * w) / 100;
  }

  const isWeightValid = Math.abs(totalWeight - 100) < 0.001;

  const formattedWeight = formatLocaleNumber(totalWeight, i18n.language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const formattedProjected = formatLocaleNumber(projectedScore, i18n.language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${prev.length + 1}`,
        criterionName: '',
        category: 'SERVICE',
        weightPercent: '0',
        targetScore: '100',
        actualScore: '100',
        commentary: '',
      },
    ]);
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateItem = (
    id: string,
    field: keyof EvaluationItemRowState,
    value: string
  ) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      setErrorMsg(null);
      if (!isWeightValid) {
        throw new Error(t('evaluation.manualDialog.weightError', { weight: formattedWeight }));
      }

      return await createManualEvaluationServerFn({
        data: {
          supplierId,
          periodStart,
          periodEnd,
          evaluationType: 'MANUAL',
          notes: notes || undefined,
          items: items.map((i) => ({
            criterionName: i.criterionName,
            category: i.category,
            weightPercent: i.weightPercent,
            targetScore: i.targetScore,
            actualScore: i.actualScore,
            commentary: i.commentary || undefined,
          })),
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-evaluations', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      toast.success(t('evaluation.manualDialog.successToast'));
      onClose();
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error && err.message ? err.message : t('evaluation.manualDialog.failedError');
      setErrorMsg(msg);
      toast.error(msg);
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !createMutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-[750px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Award className="h-5 w-5 text-primary" />
            <span>{t('evaluation.manualDialog.title')}</span>
          </DialogTitle>
        </DialogHeader>

        {errorMsg && (
          <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-4 py-2">
          {/* Period Selection */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="periodStart" className="text-xs">
                {t('evaluation.manualDialog.periodStartLabel')}{' '}
                <span className="text-destructive">*</span>
              </Label>
              <DatePicker
                id="periodStart"
                value={periodStart}
                onChange={setPeriodStart}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="periodEnd" className="text-xs">
                {t('evaluation.manualDialog.periodEndLabel')}{' '}
                <span className="text-destructive">*</span>
              </Label>
              <DatePicker
                id="periodEnd"
                value={periodEnd}
                onChange={setPeriodEnd}
                className="h-8 text-xs"
              />
            </div>
          </div>

          {/* Criteria Items Table */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t('evaluation.manualDialog.criteriaTitle')}
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddItem}
                className="h-7 text-xs gap-1"
              >
                <Plus className="h-3 w-3" />
                {t('evaluation.manualDialog.addCriterion')}
              </Button>
            </div>

            <div className="space-y-2.5">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg border border-border/80 bg-muted/20 space-y-2.5"
                >
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-5">
                      <Label className="text-[10px] text-muted-foreground">
                        {t('evaluation.manualDialog.criterionNameLabel')}
                      </Label>
                      <Input
                        value={item.criterionName}
                        onChange={(e) =>
                          handleUpdateItem(item.id, 'criterionName', e.target.value)
                        }
                        placeholder={t('evaluation.manualDialog.criterionNamePlaceholder')}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="col-span-3">
                      <Label className="text-[10px] text-muted-foreground">
                        {t('evaluation.manualDialog.categoryLabel')}
                      </Label>
                      <Select
                        value={item.category}
                        onValueChange={(val: string) =>
                          handleUpdateItem(item.id, 'category', val as EvaluationCategory)
                        }
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {EVALUATION_CATEGORIES.map((category) => (
                            <SelectItem key={category} value={category} className="text-xs">
                              {t(`enums.evaluationCategory.${category}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-2">
                      <Label className="text-[10px] text-muted-foreground">
                        {t('evaluation.manualDialog.weightLabel')}
                      </Label>
                      <Input
                        dir="ltr"
                        type="number"
                        min="1"
                        max="100"
                        value={item.weightPercent}
                        onChange={(e) =>
                          handleUpdateItem(item.id, 'weightPercent', e.target.value)
                        }
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="col-span-2 flex items-end gap-1">
                      <div className="flex-1">
                        <Label className="text-[10px] text-muted-foreground">
                          {t('evaluation.manualDialog.scoreLabel')}
                        </Label>
                        <Input
                          dir="ltr"
                          type="number"
                          min="0"
                          max="100"
                          value={item.actualScore}
                          onChange={(e) =>
                            handleUpdateItem(item.id, 'actualScore', e.target.value)
                          }
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                      {items.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRemoveItem(item.id)}
                          className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          aria-label={t('common.delete')}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>

                  <div>
                    <Input
                      value={item.commentary}
                      onChange={(e) =>
                        handleUpdateItem(item.id, 'commentary', e.target.value)
                      }
                      placeholder={t('evaluation.manualDialog.commentaryPlaceholder')}
                      className="h-7 text-xs bg-background/60"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Weights summary bar */}
            <div className="p-3 rounded-lg border bg-card flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium">
                  {t('evaluation.manualDialog.totalWeightLabel')}
                </span>
                <span
                  dir="ltr"
                  className={`text-xs font-mono font-bold px-2 py-0.5 rounded inline-block ${
                    isWeightValid
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-400'
                      : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-400'
                  }`}
                >
                  {t('evaluation.manualDialog.weightValue', { weight: formattedWeight })}
                </span>
                {!isWeightValid && (
                  <span className="text-[11px] text-rose-600">
                    {t('evaluation.manualDialog.weightMismatch')}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {t('evaluation.manualDialog.projectedScoreLabel')}
                </span>
                <span dir="ltr" className="text-sm font-black font-mono text-primary inline-block">
                  {t('evaluation.manualDialog.projectedScoreValue', {
                    score: formattedProjected,
                  })}
                </span>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-1.5 pt-1">
            <Label htmlFor="notes" className="text-xs">
              {t('evaluation.manualDialog.notesLabel')}
            </Label>
            <Textarea
              id="notes"
              value={notes}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setNotes(e.target.value)}
              placeholder={t('evaluation.manualDialog.notesPlaceholder')}
              rows={2}
              className="text-xs"
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            disabled={createMutation.isPending}
            onClick={onClose}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="button"
            onClick={() => createMutation.mutate()}
            disabled={
              createMutation.isPending || !isWeightValid || !periodStart || !periodEnd
            }
          >
            {createMutation.isPending
              ? t('evaluation.manualDialog.submitting')
              : t('evaluation.manualDialog.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
