import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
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
  Settings2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NumberStepperInput } from '@/components/ui/number-stepper-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import { calculateSplitPaymentSummary } from '../utils/pos-math';
import { checkPOSGiftCardBalanceServerFn } from '../api/pos-checkout.api';
import {
  DEFAULT_POS_PAYMENT_METHODS,
  getLocalizedPaymentMethodLabel,
} from '../utils/pos-payment-methods';
import type { PaymentMethod, PosEffectivePaymentMethodDto } from '../types/pos.types';

export interface SplitPaymentRow {
  paymentMethod: PaymentMethod;
  methodKey?: string;
  salesChannelPaymentMethodId?: string | null;
  paymentMethodId?: string | null;
  paymentMethodCode?: string | null;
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
  currencySymbol?: string;
  paymentMethods?: PosEffectivePaymentMethodDto[];
  channelHasConfiguredMethods?: boolean;
  salesChannelId?: string | null;
  salesChannelName?: string | null;
  canManageChannelPayments?: boolean;
  isLoadingPaymentMethods?: boolean;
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

function makeRowFromMethod(
  method: PosEffectivePaymentMethodDto,
  amount: string
): SplitPaymentRow {
  return {
    paymentMethod: method.legacyEnumValue,
    methodKey: method.key,
    salesChannelPaymentMethodId: method.salesChannelPaymentMethodId,
    paymentMethodId: method.paymentMethodId,
    paymentMethodCode: method.code,
    amount,
    paymentReference: '',
  };
}

export function SplitPaymentWorkbench({
  grandTotal,
  customerId,
  availableStoreCredit = '0.0000',
  allowPartialPayment = false,
  onAllowPartialChange,
  onConfirmCheckout,
  isSubmitting = false,
  errorMessage,
  currencySymbol = '$',
  paymentMethods,
  channelHasConfiguredMethods = false,
  salesChannelId,
  salesChannelName,
  canManageChannelPayments = false,
  isLoadingPaymentMethods = false,
}: SplitPaymentWorkbenchProps) {
  const { t, i18n } = useTranslation('pos');

  const resolvedMethods = useMemo<PosEffectivePaymentMethodDto[]>(() => {
    const base: PosEffectivePaymentMethodDto[] =
      paymentMethods !== undefined
        ? paymentMethods
        : DEFAULT_POS_PAYMENT_METHODS.map((pm, idx) => ({
            key: pm,
            salesChannelPaymentMethodId: null,
            paymentMethodId: null,
            code: pm,
            name: pm,
            nameAr: null,
            legacyEnumValue: pm,
            priority: idx + 1,
            requiresReference: false,
            minAmount: null,
            maxAmount: null,
            allowRefund: true,
            source: 'DEFAULT',
          }));
    return base.filter((m) => (m.legacyEnumValue === 'STORE_CREDIT' ? Boolean(customerId) : true));
  }, [paymentMethods, customerId]);

  const methodByKey = useMemo(() => {
    const map = new Map<string, PosEffectivePaymentMethodDto>();
    for (const m of resolvedMethods) map.set(m.key, m);
    return map;
  }, [resolvedMethods]);

  const noActiveChannelMethods =
    channelHasConfiguredMethods && resolvedMethods.length === 0 && !isLoadingPaymentMethods;

  const [rows, setRows] = useState<SplitPaymentRow[]>(() => {
    const first = resolvedMethods[0];
    if (first) return [makeRowFromMethod(first, Number(grandTotal).toFixed(2))];
    return [{ paymentMethod: 'CASH', methodKey: 'CASH', amount: Number(grandTotal).toFixed(2), paymentReference: '' }];
  });
  const [giftCardCheckStatus, setGiftCardCheckStatus] = useState<Record<number, string>>({});

  // Sync rows when active channel methods load/change
  useEffect(() => {
    if (isLoadingPaymentMethods) return;
    setRows((prev) => {
      if (resolvedMethods.length === 0) {
        return prev.length > 0 ? [] : prev;
      }
      const allValid =
        prev.length > 0 && prev.every((r) => methodByKey.has(r.methodKey ?? r.paymentMethod));
      return allValid ? prev : [makeRowFromMethod(resolvedMethods[0], Number(grandTotal).toFixed(2))];
    });
  }, [isLoadingPaymentMethods, resolvedMethods, methodByKey, grandTotal]);

  const summary = useMemo(
    () => calculateSplitPaymentSummary({ grandTotal, payments: rows }),
    [grandTotal, rows]
  );

  const addTenderRow = (method: PosEffectivePaymentMethodDto) => {
    const remaining = summary.remainingBalance.gt(0)
      ? summary.remainingBalance.toFixed(2)
      : '0.00';
    setRows((prev) => [...prev, makeRowFromMethod(method, remaining)]);
  };

  const updateRow = (index: number, patch: Partial<SplitPaymentRow>) => {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const removeRow = (index: number) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
  };

  const getMethodLabel = (method: PosEffectivePaymentMethodDto) => {
    if (method.source === 'SALES_CHANNEL') {
      return getLocalizedPaymentMethodLabel(method, i18n.language);
    }
    return t(`cartOps.splitPayment.tenders.${method.legacyEnumValue}`, {
      defaultValue: method.name,
    });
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

  const storeCreditMethod = resolvedMethods.find((m) => m.legacyEnumValue === 'STORE_CREDIT');

  const missingRefViolation = rows.some((r) => {
    const cfg = methodByKey.get(r.methodKey ?? r.paymentMethod);
    return (
      r.paymentMethod === 'GIFT_CARD'
        ? !r.paymentReference?.trim()
        : Boolean(cfg?.requiresReference && !r.paymentReference?.trim())
    );
  });

  const rangeViolation = rows.some((r) => {
    const cfg = methodByKey.get(r.methodKey ?? r.paymentMethod);
    if (!cfg) return false;
    const amt = Number(r.amount);
    if (!(amt > 0)) return false;
    if (cfg.minAmount !== null && amt < Number(cfg.minAmount)) return true;
    if (cfg.maxAmount !== null && amt > Number(cfg.maxAmount)) return true;
    return false;
  });

  const canSubmit =
    !isSubmitting &&
    !isLoadingPaymentMethods &&
    !noActiveChannelMethods &&
    rows.length > 0 &&
    rows.every((r) => Number(r.amount) > 0) &&
    !missingRefViolation &&
    !rangeViolation &&
    (summary.isSettled || (allowPartialPayment && Boolean(customerId)));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border bg-muted/30 p-3">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
            {t('cartOps.splitPayment.invoiceTotal')}
          </p>
          <p className="text-lg font-bold tabular-nums">
            {currencySymbol}
            {summary.grandTotal.toFixed(2)}
          </p>
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
            {t('cartOps.splitPayment.tendered')}
          </p>
          <p className="text-lg font-semibold tabular-nums">
            {currencySymbol}
            {summary.totalTendered.toFixed(2)}
          </p>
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
            {currencySymbol}
            {summary.changeDue.gt(0) ? summary.changeDue.toFixed(2) : summary.remainingBalance.toFixed(2)}
          </p>
        </div>
      </div>

      {isLoadingPaymentMethods && (
        <div className="flex items-center gap-2 rounded-md border bg-muted/20 px-3 py-3 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          <span>{t('cartOps.paymentModal.loadingMethods')}</span>
        </div>
      )}

      {noActiveChannelMethods && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive space-y-2"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">{t('cartOps.splitPayment.noActiveChannelMethodsTitle')}</p>
              <p>
                {t('cartOps.splitPayment.noActiveChannelMethodsDesc', {
                  channel: salesChannelName || salesChannelId || '',
                })}
              </p>
            </div>
          </div>
          {canManageChannelPayments && salesChannelId && (
            <Button asChild variant="outline" size="sm" className="h-7 text-xs">
              <Link
                to="/sales-channels/$channelId/payments"
                params={{ channelId: salesChannelId }}
              >
                <Settings2 className="h-3.5 w-3.5 me-1.5" />
                {t('cartOps.paymentModal.configureChannelPayments')}
              </Link>
            </Button>
          )}
        </div>
      )}

      {customerId && storeCreditMethod && Number(availableStoreCredit) > 0 && (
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
                setRows((prev) => [...prev, makeRowFromMethod(storeCreditMethod, useAmt.toFixed(2))]);
              }
            }}
          >
            {t('cartOps.splitPayment.applyCredit')}
          </Button>
        </div>
      )}

      {!isLoadingPaymentMethods && !noActiveChannelMethods && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t('cartOps.splitPayment.splitTendersTitle')}
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {resolvedMethods.map((m) => (
                <Button
                  key={m.key}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs px-2 gap-1"
                  onClick={() => addTenderRow(m)}
                >
                  <Plus className="h-3 w-3" />
                  {getMethodLabel(m)}
                </Button>
              ))}
            </div>
          </div>

          {rows.map((row, idx) => {
            const currentKey = row.methodKey ?? row.paymentMethod;
            const selectedCfg = methodByKey.get(currentKey) ?? resolvedMethods[0];
            return (
              <div key={idx} className="rounded-md border p-3 space-y-2 bg-card">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                  <div className="sm:col-span-4">
                    <Select
                      value={selectedCfg?.key ?? currentKey}
                      onValueChange={(val) => {
                        const picked = methodByKey.get(val);
                        if (!picked) return;
                        updateRow(idx, {
                          paymentMethod: picked.legacyEnumValue,
                          methodKey: picked.key,
                          salesChannelPaymentMethodId: picked.salesChannelPaymentMethodId,
                          paymentMethodId: picked.paymentMethodId,
                          paymentMethodCode: picked.code,
                        });
                      }}
                    >
                      <SelectTrigger className="h-9">
                        <span className="flex items-center gap-2 truncate">
                          {TENDER_ICONS[selectedCfg?.legacyEnumValue ?? row.paymentMethod]}
                          <span className="truncate">
                            {selectedCfg ? getMethodLabel(selectedCfg) : currentKey}
                          </span>
                        </span>
                      </SelectTrigger>
                      <SelectContent>
                        {resolvedMethods.map((m) => (
                          <SelectItem key={m.key} value={m.key}>
                            <span className="flex items-center gap-2">
                              {TENDER_ICONS[m.legacyEnumValue]}
                              {getMethodLabel(m)}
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
                          : selectedCfg?.requiresReference
                            ? t('cartOps.paymentModal.authRequiredLabel')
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
            );
          })}
        </div>
      )}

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
