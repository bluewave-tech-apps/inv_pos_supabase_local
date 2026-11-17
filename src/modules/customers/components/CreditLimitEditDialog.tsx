import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { listCurrenciesServerFn } from '@/modules/finance/api/currency.server';
import {
  UpdateCreditProfileInputSchema,
  type UpdateCreditProfileInput,
} from '../schemas/customer.schema';
import type { CustomerCreditExposureDto } from '../types/customer.types';

interface CreditLimitEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exposure: CustomerCreditExposureDto;
  onSave: (input: UpdateCreditProfileInput) => Promise<void>;
  isSubmitting?: boolean;
}

export function CreditLimitEditDialog({
  open,
  onOpenChange,
  exposure,
  onSave,
  isSubmitting,
}: CreditLimitEditDialogProps) {
  const { data: currencies = [] } = useQuery({
    queryKey: ['finance-currencies'],
    enabled: open,
    queryFn: () => listCurrenciesServerFn({ data: true }),
  });

  const form = useForm<UpdateCreditProfileInput>({
    resolver: zodResolver(UpdateCreditProfileInputSchema),
    defaultValues: {
      allowCreditSales: exposure.allowCreditSales,
      creditLimit: exposure.creditLimit,
      currencyId: exposure.currencyId,
      paymentTerms: exposure.paymentTerms ?? '',
      paymentTermsDays: exposure.paymentTermsDays,
      gracePeriodDays: exposure.gracePeriodDays,
      maxOverdueDaysAllowed: exposure.maxOverdueDaysAllowed,
      reason: '',
    },
  });

  useEffect(() => {
    if (open) {
      form.reset({
        allowCreditSales: exposure.allowCreditSales,
        creditLimit: exposure.creditLimit,
        currencyId: exposure.currencyId,
        paymentTerms: exposure.paymentTerms ?? '',
        paymentTermsDays: exposure.paymentTermsDays,
        gracePeriodDays: exposure.gracePeriodDays,
        maxOverdueDaysAllowed: exposure.maxOverdueDaysAllowed,
        reason: '',
      });
    }
  }, [open, exposure, form]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Update Customer Credit Profile</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(async (vals) => {
            await onSave(vals);
            onOpenChange(false);
          })}
          className="space-y-3"
        >
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" {...form.register('allowCreditSales')} />
            <span>Allow Credit Sales</span>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Credit Limit</Label>
              <Input {...form.register('creditLimit')} />
              {form.formState.errors.creditLimit && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.creditLimit.message}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <Label>Currency</Label>
              <Select
                value={String(form.watch('currencyId'))}
                onValueChange={(v) => form.setValue('currencyId', Number(v))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(currencies as any[]).map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.code} - {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label>Terms (Days)</Label>
              <Input type="number" {...form.register('paymentTermsDays')} />
            </div>
            <div className="space-y-1">
              <Label>Grace Days</Label>
              <Input type="number" {...form.register('gracePeriodDays')} />
            </div>
            <div className="space-y-1">
              <Label>Max Overdue</Label>
              <Input type="number" {...form.register('maxOverdueDaysAllowed')} />
            </div>
          </div>

          <div className="space-y-1">
            <Label>Payment Terms Label</Label>
            <Input {...form.register('paymentTerms')} placeholder="NET_30" />
          </div>

          <div className="space-y-1">
            <Label>Reason / Justification</Label>
            <Textarea {...form.register('reason')} rows={2} placeholder="Audit justification..." />
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save Credit Profile'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
