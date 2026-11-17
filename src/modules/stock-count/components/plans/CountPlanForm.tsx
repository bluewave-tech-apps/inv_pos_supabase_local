/**
 * Count Plan Form Component
 * Feature: 019-stock-count-management (T016)
 */

import React, { useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CreateCountPlanSchema,
  type CreateCountPlanInput,
} from '../../schemas/count-plan.schema';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, Trash2, ShieldAlert, CheckCircle2, EyeOff } from 'lucide-react';

interface CountPlanFormProps {
  companyId: string;
  warehouses: Array<{ id: string; name: string; warehouseCode: string }>;
  onSubmit: (data: CreateCountPlanInput) => Promise<void>;
  onCancel?: () => void;
  isLoading?: boolean;
}

export const CountPlanForm: React.FC<CountPlanFormProps> = ({
  companyId,
  warehouses,
  onSubmit,
  onCancel,
  isLoading = false,
}) => {
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<CreateCountPlanInput>({
    resolver: zodResolver(CreateCountPlanSchema),
    defaultValues: {
      companyId,
      name: '',
      description: '',
      countType: 'FULL_PHYSICAL',
      defaultLockMode: 'SOFT_LOCK',
      isBlindCount: true,
      requireSegregation: true,
      varianceThresholdPct: '5.00',
      recountThresholdPct: '10.00',
      scopes: [{ warehouseId: warehouses[0]?.id || '' }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'scopes',
  });

  const isBlindCount = watch('isBlindCount');
  const defaultLockMode = watch('defaultLockMode');

  const onFormSubmit = async (data: CreateCountPlanInput) => {
    try {
      setSubmissionError(null);
      await onSubmit(data);
    } catch (err: any) {
      setSubmissionError(err.message || 'Failed to create count plan');
    }
  };

  return (
    <form onSubmit={handleSubmit(onFormSubmit)} className="space-y-6 max-w-4xl mx-auto">
      <Card className="shadow-sm">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-xl font-bold">Configure Stock Count Plan</CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Define reusable physical inventory count schedules, operational locking rules, and discrepancy thresholds.
              </p>
            </div>
            <div className="flex gap-2">
              {isBlindCount && (
                <Badge variant="secondary" className="flex items-center gap-1">
                  <EyeOff className="w-3.5 h-3.5" /> Blind Count
                </Badge>
              )}
              {defaultLockMode === 'HARD_FREEZE' && (
                <Badge variant="destructive" className="flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> Hard Freeze
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {submissionError && (
            <div className="p-3 bg-destructive/15 text-destructive border border-destructive/30 rounded-md text-sm">
              {submissionError}
            </div>
          )}

          {/* General Information */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">Plan Name *</Label>
              <Input
                id="name"
                placeholder="e.g. Annual Retail Full Physical Count"
                {...register('name')}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="countType">Count Methodology *</Label>
              <select
                id="countType"
                className="w-full h-10 px-3 py-2 bg-background border border-input rounded-md text-sm"
                {...register('countType')}
              >
                <option value="FULL_PHYSICAL">Full Physical (Comprehensive)</option>
                <option value="PARTIAL">Partial (Zone / Category)</option>
                <option value="CYCLE">Cycle Count (Periodic ABC)</option>
                <option value="SURPRISE">Surprise / Unannounced Audit</option>
                <option value="LOCATION">Specific Location Audit</option>
                <option value="BATCH">Batch / Lot Audit</option>
                <option value="SERIAL">Serialised Unit Audit</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description & Audit Objective</Label>
            <textarea
              id="description"
              rows={2}
              className="w-full px-3 py-2 bg-background border border-input rounded-md text-sm"
              placeholder="State the audit objective, scope justification, and inventory guidelines..."
              {...register('description')}
            />
          </div>

          {/* Locking & Security Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-lg bg-muted/40 border">
            <div className="space-y-2">
              <Label htmlFor="defaultLockMode">Default Operational Lock Mode</Label>
              <select
                id="defaultLockMode"
                className="w-full h-10 px-3 py-2 bg-background border border-input rounded-md text-sm"
                {...register('defaultLockMode')}
              >
                <option value="SOFT_LOCK">Soft Lock (Supervisor Override Permitted)</option>
                <option value="HARD_FREEZE">Hard Freeze (Strict Checkout & Movement Blocking)</option>
                <option value="SNAPSHOT_COUNT">Snapshot Count (Non-Disruptive Dynamic Cutoff)</option>
              </select>
              <p className="text-xs text-muted-foreground">
                Determines how POS checkout registers and fulfillment dispatches are regulated during active sessions.
              </p>
            </div>

            <div className="space-y-4 pt-1">
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="isBlindCount" className="font-medium cursor-pointer">
                    Blind Physical Count
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Suppresses expected system stock figures from warehouse counters.
                  </p>
                </div>
                <input
                  type="checkbox"
                  id="isBlindCount"
                  className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                  {...register('isBlindCount')}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="requireSegregation" className="font-medium cursor-pointer">
                    Segregation of Duties
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Prevents counters and discrepancy investigators from approving their own counts.
                  </p>
                </div>
                <input
                  type="checkbox"
                  id="requireSegregation"
                  className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                  {...register('requireSegregation')}
                />
              </div>
            </div>
          </div>

          {/* Variance & Recount Thresholds */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-foreground">Discrepancy & Mandatory Recount Thresholds</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1">
                <Label htmlFor="varianceThresholdPct" className="text-xs">
                  Variance Threshold (%)
                </Label>
                <Input
                  id="varianceThresholdPct"
                  placeholder="e.g. 5.00"
                  {...register('varianceThresholdPct')}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="recountThresholdPct" className="text-xs">
                  Mandatory Recount (%)
                </Label>
                <Input
                  id="recountThresholdPct"
                  placeholder="e.g. 10.00"
                  {...register('recountThresholdPct')}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="recountThresholdVal" className="text-xs">
                  Recount Valuation (USD)
                </Label>
                <Input
                  id="recountThresholdVal"
                  placeholder="e.g. 250.00"
                  {...register('recountThresholdVal')}
                />
              </div>
            </div>
          </div>

          {/* Operational Scopes */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">Operational Warehouse Scopes</h3>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => append({ warehouseId: warehouses[0]?.id || '' })}
                className="flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Scope
              </Button>
            </div>

            {fields.map((field, index) => (
              <div key={field.id} className="flex items-center gap-3 p-3 bg-background border rounded-md">
                <div className="flex-1">
                  <Label className="text-xs text-muted-foreground">Target Warehouse *</Label>
                  <select
                    className="w-full h-9 px-3 py-1 bg-background border border-input rounded-md text-sm mt-1"
                    {...register(`scopes.${index}.warehouseId` as const)}
                  >
                    {warehouses.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.warehouseCode})
                      </option>
                    ))}
                  </select>
                </div>

                {fields.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:bg-destructive/10 mt-5"
                    onClick={() => remove(index)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
              </div>
            ))}
            {errors.scopes && (
              <p className="text-xs text-destructive">{errors.scopes.message}</p>
            )}
          </div>
        </CardContent>

        <CardFooter className="flex justify-end gap-3 border-t pt-4">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel} disabled={isLoading}>
              Cancel
            </Button>
          )}
          <Button type="submit" disabled={isLoading} className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            {isLoading ? 'Saving Plan...' : 'Save Count Plan'}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
};
