import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ShieldAlert, CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  listEligiblePosEmployeesServerFn,
  verifyEmployeePinServerFn,
} from '../api/pos-employees.api';
import { getEffectiveOverrideLimitPreviewServerFn } from '@/modules/pricing/api/price-override-policy.api';
import { usePOSCartStore, type POSCartItem } from '../stores/pos-cart.store';

export interface DiscountApprovalModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  terminalId: string;
  item: POSCartItem | null;
  mode: 'MANUAL_DISCOUNT' | 'PRICE_OVERRIDE';
}

export function DiscountApprovalModal({
  open,
  onOpenChange,
  terminalId,
  item,
  mode,
}: DiscountApprovalModalProps) {
  const { t } = useTranslation('pos');
  const [newValue, setNewValue] = useState('');
  const [reason, setReason] = useState('');
  const [supervisorId, setSupervisorId] = useState('');
  const [supervisorPin, setSupervisorPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { updateItemDiscount, updateItemPriceOverride, setOverrideApproval } = usePOSCartStore();

  const { data: supervisors = [] } = useQuery({
    queryKey: ['pos-eligible-supervisors'],
    enabled: open,
    queryFn: () => listEligiblePosEmployeesServerFn({}),
  });

  const { data: effectiveLimit } = useQuery({
    queryKey: ['pricing', 'effective-override-policy-pos', item?.productId, item?.productVariantId],
    enabled: open,
    queryFn: () =>
      getEffectiveOverrideLimitPreviewServerFn({
        data: {
          productId: item?.productId ?? null,
          productVariantId: item?.productVariantId ?? null,
        },
      }),
  });

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;

    const num = Number(newValue);
    if (Number.isNaN(num) || num < 0) {
      setError(t('registerOps.discountApproval.invalidAmount'));
      return;
    }
    if (reason.trim().length < 3) {
      setError(t('registerOps.discountApproval.reasonRequired'));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      if (supervisorId && !supervisorPin.trim()) {
        setError(t('registerOps.discountApproval.pinRequired'));
        setSubmitting(false);
        return;
      }

      let approvalId: string | null = null;
      if (supervisorId && supervisorPin.trim()) {
        const verification = await verifyEmployeePinServerFn({
          data: {
            terminalId,
            employeeId: supervisorId,
            pin: supervisorPin.trim(),
            purpose: 'SUPERVISOR_OVERRIDE',
            operationType: mode,
            reason: reason.trim(),
            inventoryItemId: item.inventoryItemId,
          },
        });
        approvalId = verification.approvalId ?? null;
        if (!approvalId) {
          throw new Error(t('registerOps.discountApproval.noApprovalToken'));
        }
        setOverrideApproval(reason.trim(), supervisorId, approvalId);
      }

      if (mode === 'MANUAL_DISCOUNT') {
        updateItemDiscount(item.inventoryItemId, num.toFixed(4));
      } else {
        updateItemPriceOverride(
          item.inventoryItemId,
          num.toFixed(4),
          reason.trim(),
          supervisorId || undefined,
          approvalId
        );
      }

      setNewValue('');
      setReason('');
      setSupervisorPin('');
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('registerOps.discountApproval.authFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-500" />
            {mode === 'MANUAL_DISCOUNT'
              ? t('registerOps.discountApproval.titleManualDiscount')
              : t('registerOps.discountApproval.titlePriceOverride')}
          </DialogTitle>
          <DialogDescription>
            {item
              ? `${t('registerOps.discountApproval.itemSummary', {
                  name: item.name,
                  sku: item.sku,
                  unitPrice: Number(item.unitPrice).toFixed(2),
                })}${
                  item.basePrice
                    ? t('registerOps.discountApproval.refPriceSuffix', {
                        basePrice: Number(item.basePrice).toFixed(2),
                      })
                    : ''
                }${
                  effectiveLimit
                    ? t('registerOps.discountApproval.limitSuffix', {
                        limit: Number(effectiveLimit.effectiveMaxDiscountPercent).toFixed(1),
                      })
                    : ''
                }`
              : t('registerOps.discountApproval.fallbackDesc')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleApply} className="space-y-4">
          <div className="space-y-1.5">
            <Label>
              {mode === 'MANUAL_DISCOUNT'
                ? t('registerOps.discountApproval.discountAmountLabel')
                : t('registerOps.discountApproval.overridePriceLabel')}
            </Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              placeholder={mode === 'MANUAL_DISCOUNT' ? 'e.g. 5.00' : item?.unitPrice || '0.00'}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label>{t('registerOps.discountApproval.reasonLabel')}</Label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('registerOps.discountApproval.reasonPlaceholder')}
              required
            />
          </div>

          <div className="rounded-md border p-3 space-y-3 bg-muted/30">
            <p className="text-xs font-medium flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-primary" />
              {t('registerOps.discountApproval.supervisorHeading')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Select value={supervisorId} onValueChange={setSupervisorId}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder={t('registerOps.discountApproval.selectSupervisor')} />
                </SelectTrigger>
                <SelectContent>
                  {supervisors.map((emp) => (
                    <SelectItem key={emp.employeeId} value={emp.employeeId}>
                      {emp.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="password"
                inputMode="numeric"
                value={supervisorPin}
                onChange={(e) => setSupervisorPin(e.target.value)}
                placeholder={t('registerOps.discountApproval.supervisorPinPlaceholder')}
                className="h-9"
              />
            </div>
          </div>

          {error && <p className="text-xs text-destructive font-medium">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('registerOps.discountApproval.cancel')}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin me-1" />
              ) : (
                <CheckCircle2 className="h-4 w-4 me-1" />
              )}
              {t('registerOps.discountApproval.applyButton')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

