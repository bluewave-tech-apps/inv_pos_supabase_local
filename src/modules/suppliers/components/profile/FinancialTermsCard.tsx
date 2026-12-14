/**
 * Financial Terms Configuration Card & Dialog
 * Feature: 009-supplier-management (US3: T035)
 * @module modules/suppliers/components/profile/FinancialTermsCard
 */

import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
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
import { CreditCard, Edit2, AlertCircle } from 'lucide-react';
import { updateSupplierFinancialsServerFn } from '../../api/supplier-banking.api';
import { PaymentMode } from '../../types/supplier.types';
import type { SupplierDetailDTO } from '../../types/supplier.types';
import { useCompanyCurrency } from '@/modules/organization/hooks/useCompanyContext';
import { useAuthorization } from '@/modules/rbac/hooks/useAuthorization';
import { formatLocaleNumber } from '@/lib/i18n/format';

interface FinancialTermsCardProps {
  supplier: SupplierDetailDTO;
}

export const FinancialTermsCard: React.FC<FinancialTermsCardProps> = ({ supplier }) => {
  const { t, i18n } = useTranslation('suppliers');
  const companyCurrency = useCompanyCurrency();
  const { hasPermission } = useAuthorization();
  const canManage = hasPermission('suppliers.financial.manage');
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

  useEffect(() => {
    if (isDialogOpen) {
      setErrorMsg(null);
      setFormData({
        paymentMode: supplier.paymentMode,
        creditLimit: supplier.creditLimit || '0.0000',
        creditPeriodDays: supplier.creditPeriodDays || 0,
        creditRating: supplier.creditRating || '',
        paymentTerms: supplier.paymentTerms || '',
      });
    }
  }, [isDialogOpen, supplier]);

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
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplier.id] });
      queryClient.invalidateQueries({ queryKey: ['supplier-credit-exposure', supplier.id] });
      toast.success(t('financials.termsUpdatedToast'));
      setIsDialogOpen(false);
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error && err.message ? err.message : t('financials.updateFailedError');
      setErrorMsg(msg);
      toast.error(msg);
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

  const displayCurrency = supplier.currencyCode || companyCurrency.code || 'EGP';

  return (
    <>
      <Card className="border border-border/80 shadow-xs">
        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold tracking-tight text-foreground flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-primary" />
            <span>{t('financials.termsCardTitle')}</span>
          </CardTitle>
          {canManage && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsDialogOpen(true)}
              className="h-7 text-xs gap-1.5"
            >
              <Edit2 className="h-3 w-3" />
              {t('financials.editTerms')}
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">
                {t('financials.paymentMode')}
              </span>
              <span className="text-sm font-semibold text-foreground mt-0.5 inline-block">
                {t(`enums.paymentMode.${supplier.paymentMode}`)}
              </span>
            </div>

            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">
                {t('financials.creditPeriod')}
              </span>
              <span className="text-sm font-semibold text-foreground mt-0.5 inline-block font-mono">
                {supplier.creditPeriodDays
                  ? t('financials.exposure.termsDays', {
                      days: formatLocaleNumber(supplier.creditPeriodDays, i18n.language),
                    })
                  : t('enums.paymentMode.CASH')}
              </span>
            </div>

            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">
                {t('financials.creditRating')}
              </span>
              <span
                dir="ltr"
                className="text-sm font-semibold text-foreground mt-0.5 inline-block font-mono"
              >
                {supplier.creditRating || t('financials.unrated')}
              </span>
            </div>

            <div>
              <span className="text-[11px] text-muted-foreground block font-medium">
                {t('financials.paymentTerms')}
              </span>
              <span className="text-sm font-semibold text-foreground mt-0.5 inline-block">
                {supplier.paymentTerms || t('financials.standardTerms')}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Edit Terms Dialog */}
      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          if (!open && mutation.isPending) return;
          setIsDialogOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold">
              {t('financials.editDialogTitle')}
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
              <Label className="text-xs">{t('financials.paymentMode')}</Label>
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
                    {t(`enums.paymentMode.${mode}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="creditLimit" className="text-xs">
                  {t('financials.creditLimitCurrency', { currency: displayCurrency })}
                </Label>
                <Input
                  id="creditLimit"
                  dir="ltr"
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
                  {t('financials.creditPeriodDays')}
                </Label>
                <Input
                  id="creditPeriod"
                  dir="ltr"
                  type="number"
                  min="0"
                  disabled={formData.paymentMode === PaymentMode.CASH}
                  value={formData.creditPeriodDays}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      creditPeriodDays: Number.parseInt(e.target.value, 10) || 0,
                    }))
                  }
                  className="h-8 text-xs font-mono mt-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="creditRating" className="text-xs">
                  {t('financials.creditRatingLabel')}
                </Label>
                <Input
                  id="creditRating"
                  dir="ltr"
                  value={formData.creditRating}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, creditRating: e.target.value }))
                  }
                  placeholder={t('financials.creditRatingPlaceholder')}
                  className="h-8 text-xs mt-1 uppercase"
                />
              </div>

              <div>
                <Label htmlFor="paymentTerms" className="text-xs">
                  {t('financials.paymentTermsClause')}
                </Label>
                <Input
                  id="paymentTerms"
                  value={formData.paymentTerms}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, paymentTerms: e.target.value }))
                  }
                  placeholder={t('financials.paymentTermsPlaceholder')}
                  className="h-8 text-xs mt-1"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={mutation.isPending}
              onClick={() => setIsDialogOpen(false)}
              className="text-xs"
            >
              {t('common.cancel')}
            </Button>
            <Button
              size="sm"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate()}
              className="text-xs"
            >
              {mutation.isPending ? t('common.saving') : t('financials.saveTerms')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

