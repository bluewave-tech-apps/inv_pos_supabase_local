/**
 * Create Tiered Price Schedule Dialog
 * Feature: 009-supplier-management (US5: T048)
 * @module modules/suppliers/components/profile/PriceScheduleDialog
 */

import React, { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AlertCircle, Tag, Plus, Trash2 } from 'lucide-react';
import { createPriceScheduleServerFn } from '../../api/supplier-pricing.api';
import type { SupplierProductDTO } from '../../types/supplier.types';
import { DatePicker } from '@/components/ui/date-picker';
import { useCompanyCurrency } from '@/modules/organization/hooks/useCompanyContext';
import { listCurrenciesServerFn } from '@/modules/finance/api/currency.server';

interface PriceScheduleDialogProps {
  supplierId: string;
  products: SupplierProductDTO[];
  preselectedProductId?: string;
  isOpen: boolean;
  onClose: () => void;
}

interface PriceTierRow {
  rowKey: string;
  minQuantity: string;
  maxQuantity: string;
  unitPrice: string;
}

interface CurrencyOption {
  id: string | number | bigint;
  code: string;
  symbol?: string | null;
}

const getDefaultTiers = (): PriceTierRow[] => [
  { rowKey: 'tier-1', minQuantity: '1.0000', maxQuantity: '49.0000', unitPrice: '100.0000' },
  { rowKey: 'tier-2', minQuantity: '50.0000', maxQuantity: '', unitPrice: '90.0000' },
];

export const PriceScheduleDialog: React.FC<PriceScheduleDialogProps> = ({
  supplierId,
  products,
  preselectedProductId,
  isOpen,
  onClose,
}) => {
  const { t } = useTranslation('suppliers');
  const companyCurrency = useCompanyCurrency();
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: currencies = [] } = useQuery({
    queryKey: ['currencies-list'],
    queryFn: async () => {
      return await listCurrenciesServerFn({ data: true });
    },
    enabled: isOpen,
  });

  const [supplierProductId, setSupplierProductId] = useState(
    preselectedProductId || products[0]?.id || ''
  );
  const [currencyId, setCurrencyId] = useState(companyCurrency?.id ? companyCurrency.id.toString() : '');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [effectiveTo, setEffectiveTo] = useState('');
  const [priceBreaks, setPriceBreaks] = useState<PriceTierRow[]>(getDefaultTiers);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setSupplierProductId(preselectedProductId || products[0]?.id || '');
      if (companyCurrency?.id) {
        setCurrencyId(companyCurrency.id.toString());
      }
      setEffectiveFrom(new Date().toISOString().split('T')[0]);
      setEffectiveTo('');
      setPriceBreaks(getDefaultTiers());
    }
  }, [isOpen, preselectedProductId, products, companyCurrency?.id]);

  const addTier = () => {
    const lastTier = priceBreaks[priceBreaks.length - 1];
    const nextMin =
      lastTier && lastTier.maxQuantity ? String(Number(lastTier.maxQuantity) + 1) : '100';
    setPriceBreaks([
      ...priceBreaks,
      {
        rowKey: `tier-${Date.now()}-${priceBreaks.length + 1}`,
        minQuantity: nextMin,
        maxQuantity: '',
        unitPrice: '',
      },
    ]);
  };

  const removeTier = (index: number) => {
    if (priceBreaks.length <= 1) return;
    setPriceBreaks(priceBreaks.filter((_, i) => i !== index));
  };

  const updateTier = (
    index: number,
    field: 'minQuantity' | 'maxQuantity' | 'unitPrice',
    val: string
  ) => {
    setPriceBreaks((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  };

  const mutation = useMutation({
    mutationFn: async () => {
      setErrorMsg(null);
      return await createPriceScheduleServerFn({
        data: {
          supplierProductId,
          currencyId,
          effectiveFrom: new Date(effectiveFrom).toISOString(),
          effectiveTo: effectiveTo ? new Date(effectiveTo).toISOString() : null,
          priceBreaks: priceBreaks.map((b) => ({
            minQuantity: b.minQuantity,
            maxQuantity: b.maxQuantity ? b.maxQuantity : null,
            unitPrice: b.unitPrice,
          })),
        },
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['supplier-pricing-schedules', supplierId] });
      queryClient.invalidateQueries({ queryKey: ['supplier-detail', supplierId] });
      toast.success(t('pricing.dialog.successToast'));
      onClose();
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error && err.message ? err.message : t('pricing.dialog.failedError');
      setErrorMsg(msg);
      toast.error(msg);
    },
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !mutation.isPending && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold flex items-center gap-2">
            <Tag className="h-4 w-4 text-primary" />
            <span>{t('pricing.dialog.title')}</span>
          </DialogTitle>
        </DialogHeader>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-destructive/10 text-destructive text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="space-y-4 py-2">
          {/* Product Mapping Picker */}
          <div>
            <Label className="text-xs">
              {t('pricing.dialog.productLabel')} <span className="text-destructive">*</span>
            </Label>
            <Select value={supplierProductId} onValueChange={setSupplierProductId}>
              <SelectTrigger className="h-8 text-xs mt-1">
                <SelectValue placeholder={t('pricing.dialog.productPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {products.map((p) => (
                  <SelectItem key={p.id} value={p.id} className="text-xs">
                    {t('pricing.dialog.productOption', {
                      name: p.productName,
                      sku: p.productSku,
                      uom: p.purchaseUomName,
                    })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Currency & Date Range */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs">
                {t('pricing.dialog.currencyLabel')} <span className="text-destructive">*</span>
              </Label>
              <Select value={currencyId} onValueChange={setCurrencyId}>
                <SelectTrigger className="h-8 text-xs mt-1">
                  <SelectValue
                    placeholder={companyCurrency?.code || t('pricing.dialog.currencyPlaceholder')}
                  />
                </SelectTrigger>
                <SelectContent>
                  {(currencies as CurrencyOption[]).map((c) => (
                    <SelectItem key={c.id.toString()} value={c.id.toString()} className="text-xs">
                      {c.code} {c.symbol ? `(${c.symbol})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="effectiveFrom" className="text-xs">
                {t('pricing.dialog.effectiveFromLabel')} <span className="text-destructive">*</span>
              </Label>
              <div className="mt-1">
                <DatePicker
                  id="effectiveFrom"
                  value={effectiveFrom}
                  onChange={setEffectiveFrom}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="effectiveTo" className="text-xs">
                {t('pricing.dialog.effectiveToLabel')}
              </Label>
              <div className="mt-1">
                <DatePicker
                  id="effectiveTo"
                  value={effectiveTo}
                  onChange={setEffectiveTo}
                  allowClear
                  className="h-8 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Volume Tiers */}
          <div className="space-y-2 pt-2 border-t">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold">{t('pricing.dialog.tiersTitle')}</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addTier}
                className="h-7 text-xs gap-1"
              >
                <Plus className="h-3 w-3" />
                {t('pricing.dialog.addTier')}
              </Button>
            </div>

            <div className="space-y-2">
              {priceBreaks.map((tier, idx) => (
                <div key={tier.rowKey} className="flex items-center gap-2 text-xs">
                  <div className="flex-1">
                    <Input
                      dir="ltr"
                      placeholder={t('pricing.dialog.minQtyPlaceholder')}
                      value={tier.minQuantity}
                      onChange={(e) => updateTier(idx, 'minQuantity', e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <span className="text-muted-foreground">{t('pricing.dialog.toSeparator')}</span>
                  <div className="flex-1">
                    <Input
                      dir="ltr"
                      placeholder={t('pricing.dialog.maxQtyPlaceholder')}
                      value={tier.maxQuantity}
                      onChange={(e) => updateTier(idx, 'maxQuantity', e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  <div className="flex-1">
                    <Input
                      dir="ltr"
                      placeholder={t('pricing.dialog.unitPricePlaceholder')}
                      value={tier.unitPrice}
                      onChange={(e) => updateTier(idx, 'unitPrice', e.target.value)}
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                  {priceBreaks.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeTier(idx)}
                      className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                      aria-label={t('common.delete')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={mutation.isPending}
            onClick={onClose}
            className="text-xs"
          >
            {t('common.cancel')}
          </Button>
          <Button
            size="sm"
            disabled={
              mutation.isPending ||
              !supplierProductId ||
              !currencyId ||
              !effectiveFrom ||
              priceBreaks.length === 0
            }
            onClick={() => mutation.mutate()}
            className="text-xs"
          >
            {mutation.isPending ? t('common.saving') : t('pricing.dialog.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

