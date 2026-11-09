/**
 * Manual Supplier Performance Evaluation Dialog
 * Feature: 009-supplier-management (US8: T075)
 * @module modules/suppliers/components/profile/ManualEvaluationDialog
 */

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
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
import {
  Plus,
  Trash2,
  AlertCircle,
  Award,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import { createManualEvaluationServerFn } from '../../api/supplier-evaluations.api';
import type { EvaluationCategory } from '../../types/supplier.types';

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

const DEFAULT_ITEMS: EvaluationItemRowState[] = [
  {
    id: '1',
    criterionName: 'On-Time Delivery & Dispatch',
    category: 'DELIVERY',
    weightPercent: '30',
    targetScore: '100',
    actualScore: '90',
    commentary: 'Adherence to purchase order agreed delivery window',
  },
  {
    id: '2',
    criterionName: 'Product Quality & Packaging',
    category: 'QUALITY',
    weightPercent: '30',
    targetScore: '100',
    actualScore: '95',
    commentary: 'Goods receipt inspection acceptance rate and absence of defects',
  },
  {
    id: '3',
    criterionName: 'Order Fulfillment & Line Fill Rate',
    category: 'FULFILLMENT',
    weightPercent: '20',
    targetScore: '100',
    actualScore: '90',
    commentary: 'Shipped quantities matching PO ordered quantities',
  },
  {
    id: '4',
    criterionName: 'Price Competitiveness & Invoice Accuracy',
    category: 'PRICING',
    weightPercent: '10',
    targetScore: '100',
    actualScore: '85',
    commentary: 'Adherence to contracted price breaks and billing accuracy',
  },
  {
    id: '5',
    criterionName: 'Customer Service & Responsiveness',
    category: 'SERVICE',
    weightPercent: '10',
    targetScore: '100',
    actualScore: '90',
    commentary: 'Supplier account manager responsiveness and issue resolution',
  },
];

export const ManualEvaluationDialog: React.FC<ManualEvaluationDialogProps> = ({
  supplierId,
  isOpen,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const today = new Date();
  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(today.getDate() - 90);

  const [periodStart, setPeriodStart] = useState(
    ninetyDaysAgo.toISOString().split('T')[0]
  );
  const [periodEnd, setPeriodEnd] = useState(today.toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<EvaluationItemRowState[]>(DEFAULT_ITEMS);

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

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: Math.random().toString(),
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
      if (!isWeightValid) {
        throw new Error(`Total criteria weights must equal 100% (currently ${totalWeight.toFixed(1)}%)`);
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
      queryClient.invalidateQueries({ queryKey: ['supplier', supplierId] });
      onClose();
    },
    onError: (err: any) => {
      setErrorMsg(err.message || 'Failed to submit supplier evaluation');
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[750px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Award className="h-5 w-5 text-primary" />
            <span>Create Structured Supplier Evaluation</span>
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
                Period Start Date *
              </Label>
              <Input
                id="periodStart"
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="periodEnd" className="text-xs">
                Period End Date *
              </Label>
              <Input
                id="periodEnd"
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="text-sm"
              />
            </div>
          </div>

          {/* Criteria Items Table */}
          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Evaluation Criteria & Weighting
              </Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddItem}
                className="h-7 text-xs gap-1"
              >
                <Plus className="h-3 w-3" />
                Add Criterion
              </Button>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg border border-border/80 bg-muted/20 space-y-2.5"
                >
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-5">
                      <Label className="text-[10px] text-muted-foreground">Criterion Name</Label>
                      <Input
                        value={item.criterionName}
                        onChange={(e) =>
                          handleUpdateItem(item.id, 'criterionName', e.target.value)
                        }
                        placeholder="e.g. Delivery Punctuality"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="col-span-3">
                      <Label className="text-[10px] text-muted-foreground">Category</Label>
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
                          <SelectItem value="DELIVERY">Delivery</SelectItem>
                          <SelectItem value="QUALITY">Quality</SelectItem>
                          <SelectItem value="FULFILLMENT">Fulfillment</SelectItem>
                          <SelectItem value="PRICING">Pricing</SelectItem>
                          <SelectItem value="SERVICE">Service</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-2">
                      <Label className="text-[10px] text-muted-foreground">Weight (%)</Label>
                      <Input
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
                        <Label className="text-[10px] text-muted-foreground">Score (0-100)</Label>
                        <Input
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
                      placeholder="Auditor comments / notes for this criterion..."
                      className="h-7 text-xs bg-background/60"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Weights summary bar */}
            <div className="p-3 rounded-lg border bg-card flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium">Total Criteria Weight:</span>
                <span
                  className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                    isWeightValid
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-400'
                      : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-400'
                  }`}
                >
                  {totalWeight.toFixed(1)}% / 100%
                </span>
                {!isWeightValid && (
                  <span className="text-[11px] text-rose-600">
                    Must equal exactly 100%
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Projected Score:</span>
                <span className="text-sm font-black font-mono text-primary">
                  {projectedScore.toFixed(1)} / 100
                </span>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-1.5 pt-1">
            <Label htmlFor="notes" className="text-xs">
              General Evaluation Notes / Summary
            </Label>
            <Textarea
              id="notes"
              value={notes}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setNotes(e.target.value)}
              placeholder="Summary of vendor performance review meeting and recommendations..."
              rows={2}
              className="text-xs"
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => createMutation.mutate()}
            disabled={createMutation.isPending || !isWeightValid}
          >
            {createMutation.isPending ? 'Submitting...' : 'Submit Evaluation'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
