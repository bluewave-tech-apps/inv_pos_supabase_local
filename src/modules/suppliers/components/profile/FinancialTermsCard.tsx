/**
 * Financial Terms Configuration Card & Dialog
 * Feature: 009-supplier-management (US3: T035)
 * @module modules/suppliers/components/profile/FinancialTermsCard
 */

import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { CreditCard, Edit2, ShieldCheck, AlertCircle } from 'lucide-react';
import { updateSupplierFinancialsServerFn } from '../../api/supplier-banking.api';
import { PaymentMode } from '../../types/supplier.types';
import type { SupplierDetailDTO } from '../../types/supplier.types';
import { useCompanyCurrency } from '@/modules/organization/hooks/useCompanyContext';

interface FinancialTermsCardProps {
  supplier: SupplierDetailDTO;
}

export const FinancialTermsCard: React.FC<FinancialTermsCardProps> = ({ supplier }) => {
  const companyCurrency = useCompanyCurrency();
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    paymentMode: supplier.paymentMode,
    creditLimit: supplier.creditLimit || '0.0000',
    creditPeriodDays: supplier.creditPeriodDays || 0,
    creditRating: supplier.creditRating || '',
    paymentTerms: supplier.paymentTerms || '',
  });

  const mutation = useMutation({
    mutationFn: async () => {
      setErrorMsg(null);
      return await updateSupplierFinancialsServerFn({
        data: {
          supplierId: supplier.id,
          paymentMode: formData.paymentMode,
          creditLimit: formData.creditLimit,
          creditPeriodDays: Number(formData.creditPeriodDays),
          creditRating: formData.creditRating || null,
          paymentTerms: formData.paymentTerms || null,
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier', supplier.id] });
      queryClient.invalidateQueries({ queryKey: ['supplier-credit-exposure', supplier.id] });
      setIsDialogOpen(false);
    },
    onError: (err: any) => {
      setErrorMsg(err.message || 'Failed to update financial terms');
    },
  });

  const handleModeChange = (mode: PaymentMode) => {
    if (mode === PaymentMode.CASH) {
      setFormData((prev) => ({
        ...prev,
        paymentMode: mode,
        creditLimit: '0.0000',
        creditPeriodDays: 0,
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        paymentMode: mode,
      }));
    }
  };

  return (
    <>
      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-primary" />
            <span>Commercial & Financial Terms</span>
          </CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsDialogOpen(true)}
            className="h-7 text-xs gap-1.5"
          >
            <Edit2 className="h-3 w-3" />
            Edit Terms
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">Payment Mode</span>
              <span className="text-sm font-semibold text-foreground mt-0.5 inline-block">
                {supplier.paymentMode}
              </span>
            </div>

            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">Credit Period</span>
              <span className="text-sm font-semibold text-foreground mt-0.5 inline-block font-mono">
                {supplier.creditPeriodDays ? `${supplier.creditPeriodDays} Days` : 'Immediate / Cash'}
              </span>
            </div>

            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">Credit Rating</span>
              <span className="text-sm font-semibold text-foreground mt-0.5 inline-block font-mono">
                {supplier.creditRating || 'Unrated'}
              </span>
            </div>

            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">Payment Terms</span>
              <span className="text-sm font-semibold text-foreground mt-0.5 inline-block">
                {supplier.paymentTerms || 'Standard Terms'}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Edit Terms Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              Edit Supplier Financial Terms
            </DialogTitle>
          </DialogHeader>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs">Payment Mode</Label>
              <div className="grid grid-cols-3 gap-2 mt-1.5">
                {(['CASH', 'CREDIT', 'BOTH'] as PaymentMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleModeChange(mode)}
                    className={`py-2 text-xs font-semibold rounded-md border text-center transition-colors ${
                      formData.paymentMode === mode
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'border-input hover:bg-muted/60 text-muted-foreground'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="creditLimit" className="text-xs">
                  Credit Limit ({supplier.currencyCode || companyCurrency.code})
                </Label>
                <Input
                  id="creditLimit"
                  disabled={formData.paymentMode === PaymentMode.CASH}
                  value={formData.creditLimit}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, creditLimit: e.target.value }))
                  }
                  className="h-8 text-xs font-mono mt-1"
                />
              </div>

              <div>
                <Label htmlFor="creditPeriod" className="text-xs">
                  Credit Period (Days)
                </Label>
                <Input
                  id="creditPeriod"
                  type="number"
                  min="0"
                  disabled={formData.paymentMode === PaymentMode.CASH}
                  value={formData.creditPeriodDays}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      creditPeriodDays: parseInt(e.target.value, 10) || 0,
                    }))
                  }
                  className="h-8 text-xs font-mono mt-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="creditRating" className="text-xs">
                  Credit Rating (e.g. AAA, A, B)
                </Label>
                <Input
                  id="creditRating"
                  value={formData.creditRating}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, creditRating: e.target.value }))
                  }
                  placeholder="AAA / AA / B"
                  className="h-8 text-xs mt-1 uppercase"
                />
              </div>

              <div>
                <Label htmlFor="paymentTerms" className="text-xs">
                  Payment Terms Clause
                </Label>
                <Input
                  id="paymentTerms"
                  value={formData.paymentTerms}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, paymentTerms: e.target.value }))
                  }
                  placeholder="e.g. Net 30, COD"
                  className="h-8 text-xs mt-1"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsDialogOpen(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate()}
              className="text-xs"
            >
              {mutation.isPending ? 'Saving...' : 'Save Terms'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

