import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CreditCard,
  Banknote,
  Gift,
  Wallet,
  Building2,
  Coins,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { NumberStepperInput } from '@/components/ui/number-stepper-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { calculateSplitPaymentSummary } from '../utils/pos-math';
import { checkPOSGiftCardBalanceServerFn } from '../api/pos-checkout.api';
import type { PaymentMethod } from '../types/pos.types';

export interface SplitPaymentRow {
  paymentMethod: PaymentMethod;
  amount: string;
  paymentReference?: string;
}

export interface SplitPaymentWorkbenchProps {
  grandTotal: string;
  customerId?: string | null;
  availableStoreCredit?: string;
  allowPartialPayment?: boolean;
  onAllowPartialChange?: (allow: boolean) => void;
  onConfirmCheckout: (payments: SplitPaymentRow[]) => void;
  isSubmitting?: boolean;
  errorMessage?: string | null;
}

const TENDER_ICONS: Record<PaymentMethod, React.ReactNode> = {
  CASH: <Banknote className="h-3.5 w-3.5" />,
  CARD: <CreditCard className="h-3.5 w-3.5" />,
  BANK_TRANSFER: <Building2 className="h-3.5 w-3.5" />,
  MOBILE_WALLET: <Wallet className="h-3.5 w-3.5" />,
  STORE_CREDIT: <Coins className="h-3.5 w-3.5" />,
  GIFT_CARD: <Gift className="h-3.5 w-3.5" />,
  OTHER: <CheckCircle2 className="h-3.5 w-3.5" />,
};

export function SplitPaymentWorkbench({
  grandTotal,
  customerId,
  availableStoreCredit = '0.0000',
  allowPartialPayment = false,
  onAllowPartialChange,
  onConfirmCheckout,
  isSubmitting = false,
  errorMessage,
}: SplitPaymentWorkbenchProps) {
  const { t } = useTranslation('pos');
  const [rows, setRows] = useState<SplitPaymentRow[]>([
    { paymentMethod: 'CASH', amount: Number(grandTotal).toFixed(2), paymentReference: '' },
  ]);
  const [giftCardCheckStatus, setGiftCardCheckStatus] = useState<Record<number, string>>({});

  const summary = useMemo(
    () => calculateSplitPaymentSummary({ grandTotal, payments: rows }),
    [grandTotal, rows]
  );

  const addTenderRow = (method: PaymentMethod = 'CARD') => {
    const remaining = summary.remainingBalance.gt(0)
      ? summary.remainingBalance.toFixed(2)
      : '0.00';
    setRows((prev) => [...prev, { paymentMethod: method, amount: remaining, paymentReference: '' }]);
  };

  const updateRow = (index: number, patch: Partial<SplitPaymentRow>) => {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const removeRow = (index: number) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
  };

  const handleCheckGiftCard = async (index: number) => {
    const ref = rows[index]?.paymentReference?.trim();
    if (!ref) return;
    try {
      const res = await checkPOSGiftCardBalanceServerFn({ data: { cardNumber: ref } });
      setGiftCardCheckStatus((prev) => ({
        ...prev,
        [index]: res.isValid
          ? t('cartOps.splitPayment.giftCardActiveBalance', {
              balance: Number(res.availableBalance).toFixed(2),
            })
          : res.message || t('cartOps.splitPayment.giftCardInvalid', { status: res.status }),
      }));
    } catch (err) {
      setGiftCardCheckStatus((prev) => ({
        ...prev,
        [index]: err instanceof Error ? err.message : t('cartOps.splitPayment.giftCardCheckFailed'),
      }));
    }
  };

  const canSubmit =
    !isSubmitting &&
    rows.every((r) => Number(r.amount) > 0) &&
    rows.every((r) => r.paymentMethod !== 'GIFT_CARD' || Boolean(r.paymentReference?.trim())) &&
    (summary.isSettled || (allowPartialPayment && Boolean(customerId)));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border bg-muted/30 p-3">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
            {t('cartOps.splitPayment.invoiceTotal')}
          </p>
          <p className="text-lg font-bold tabular-nums">${summary.grandTotal.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
            {t('cartOps.splitPayment.tendered')}
          </p>
          <p className="text-lg font-semibold tabular-nums">${summary.totalTendered.toFixed(2)}</p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
            {summary.changeDue.gt(0)
              ? t('cartOps.splitPayment.changeDue')
              : t('cartOps.splitPayment.remaining')}
          </p>
          <p
            className={`text-lg font-bold tabular-nums ${
              summary.changeDue.gt(0)
                ? 'text-emerald-600'
                : summary.remainingBalance.gt(0)
                  ? 'text-amber-600'
                  : 'text-emerald-600'
            }`}
          >
            ${summary.changeDue.gt(0) ? summary.changeDue.toFixed(2) : summary.remainingBalance.toFixed(2)}
          </p>
        </div>
      </div>

      {customerId && Number(availableStoreCredit) > 0 && (
        <div className="flex items-center justify-between rounded-md border border-blue-500/30 bg-blue-500/5 px-3 py-2 text-xs">
          <span>
            {t('cartOps.splitPayment.storeCreditAvailable', {
              amount: Number(availableStoreCredit).toFixed(2),
            })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => {
              const useAmt = Math.min(Number(availableStoreCredit), Number(summary.remainingBalance || grandTotal));
              if (useAmt > 0) {
                setRows((prev) => [
                  ...prev,
                  { paymentMethod: 'STORE_CREDIT', amount: useAmt.toFixed(2), paymentReference: '' },
                ]);
              }
            }}
          >
            {t('cartOps.splitPayment.applyCredit')}
          </Button>
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('cartOps.splitPayment.splitTendersTitle')}
          </Label>
          <div className="flex flex-wrap gap-1.5">
            {(['CASH', 'CARD', 'GIFT_CARD', 'MOBILE_WALLET'] as PaymentMethod[]).map((m) => (
              <Button
                key={m}
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs px-2 gap-1"
                onClick={() => addTenderRow(m)}
              >
                <Plus className="h-3 w-3" />
                {t(`cartOps.splitPayment.tenders.${m}`)}
              </Button>
            ))}
          </div>
        </div>

        {rows.map((row, idx) => (
          <div key={idx} className="rounded-md border p-3 space-y-2 bg-card">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <div className="sm:col-span-4">
                <Select
                  value={row.paymentMethod}
                  onValueChange={(val) => updateRow(idx, { paymentMethod: val as PaymentMethod })}
                >
                  <SelectTrigger className="h-9">
                    <span className="flex items-center gap-2 truncate">
                      {TENDER_ICONS[row.paymentMethod]}
                      <span className="truncate">
                        {t(`cartOps.splitPayment.tenders.${row.paymentMethod}`)}
                      </span>
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(TENDER_ICONS) as PaymentMethod[]).map((m) => (
                      <SelectItem key={m} value={m}>
                        <span className="flex items-center gap-2">
                          {TENDER_ICONS[m]}
                          {t(`cartOps.splitPayment.tenders.${m}`)}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-4">
                <NumberStepperInput
                  min={0}
                  step={1}
                  precision={2}
                  value={row.amount}
                  ariaLabel={t('cartOps.splitPayment.splitAmountAria', { index: idx + 1 })}
                  onChange={(val) => updateRow(idx, { amount: val })}
                  placeholder="0.00"
                />
              </div>
              <div className="sm:col-span-3">
                <Input
                  value={row.paymentReference || ''}
                  onChange={(e) => updateRow(idx, { paymentReference: e.target.value })}
                  className="h-9 text-xs"
                  placeholder={
                    row.paymentMethod === 'GIFT_CARD'
                      ? t('cartOps.splitPayment.giftCardPlaceholder')
                      : t('cartOps.splitPayment.refPlaceholder')
                  }
                />
              </div>
              <div className="sm:col-span-1 flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={rows.length <= 1}
                  onClick={() => removeRow(idx)}
                  className="h-8 w-8 text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {row.paymentMethod === 'GIFT_CARD' && (
              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-muted-foreground">
                  {giftCardCheckStatus[idx] || t('cartOps.splitPayment.giftCardPrompt')}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-6 text-[11px]"
                  onClick={() => handleCheckGiftCard(idx)}
                >
                  {t('cartOps.splitPayment.verifyCard')}
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      {customerId && onAllowPartialChange && (
        <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={allowPartialPayment}
            onChange={(e) => onAllowPartialChange(e.target.checked)}
            className="rounded border-input"
          />
          {t('cartOps.splitPayment.allowPartialPayment')}
        </label>
      )}

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <Button
        type="button"
        className="w-full h-11 text-sm font-semibold"
        disabled={!canSubmit}
        onClick={() => onConfirmCheckout(rows)}
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin me-2" />
            {t('cartOps.splitPayment.processing')}
          </>
        ) : (
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" />
            {t('cartOps.splitPayment.completeSale', { total: summary.grandTotal.toFixed(2) })}
          </span>
        )}
      </Button>
    </div>
  );
}

