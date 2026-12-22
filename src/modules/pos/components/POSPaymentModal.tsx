/**
 * POS Split Tender Payment & Thermal Receipt Modal
 * Feature: 010-transactions-management & 014-pos-management-module
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import Decimal from 'decimal.js';
import {
  Banknote,
  CreditCard,
  Wallet,
  Building2,
  Coins,
  Gift,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Settings2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { NumberStepperInput } from '@/components/ui/number-stepper-input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@/components/ui/select';
import type { TaxDocumentSummaryItem } from '@/modules/taxes/types/tax.types';
import type { PaymentMethod, PosEffectivePaymentMethodDto } from '../types/pos.types';
import {
  DEFAULT_POS_PAYMENT_METHODS,
  getLocalizedPaymentMethodLabel,
} from '../utils/pos-payment-methods';

export interface SplitPaymentLine {
  paymentMethod: PaymentMethod;
  methodKey?: string;
  salesChannelPaymentMethodId?: string | null;
  paymentMethodId?: string | null;
  paymentMethodCode?: string | null;
  amount: string;
  paymentReference?: string;
}

interface POSPaymentModalProps {
  isOpen: boolean;
  grandTotal: string;
  availableStoreCredit: string;
  hasCustomer: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirmCheckout: (payments: SplitPaymentLine[]) => Promise<void>;
  currencySymbol?: string;
  allowSplitPayments?: boolean;
  maxPaymentMethodsPerSale?: number;
  allowOverTenderCashOnly?: boolean;
  requireReferenceForCard?: boolean;
  enabledPaymentMethods?: Array<SplitPaymentLine['paymentMethod']>;
  paymentMethods?: PosEffectivePaymentMethodDto[];
  channelHasConfiguredMethods?: boolean;
  salesChannelId?: string | null;
  salesChannelName?: string | null;
  canManageChannelPayments?: boolean;
  isLoadingPaymentMethods?: boolean;
  taxSummary?: TaxDocumentSummaryItem[];
  taxTotal?: string;
}

function safeDecimal(raw: string | undefined | null): Decimal {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return new Decimal(0);
  try {
    const dec = new Decimal(trimmed);
    return dec.isFinite() ? dec : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
}

function renderMethodIcon(legacyEnum: PaymentMethod) {
  switch (legacyEnum) {
    case 'CASH':
      return <Banknote className="w-3.5 h-3.5 shrink-0" />;
    case 'CARD':
      return <CreditCard className="w-3.5 h-3.5 shrink-0" />;
    case 'MOBILE_WALLET':
      return <Wallet className="w-3.5 h-3.5 shrink-0" />;
    case 'BANK_TRANSFER':
      return <Building2 className="w-3.5 h-3.5 shrink-0" />;
    case 'STORE_CREDIT':
      return <Coins className="w-3.5 h-3.5 shrink-0" />;
    case 'GIFT_CARD':
      return <Gift className="w-3.5 h-3.5 shrink-0" />;
    default:
      return <Plus className="w-3.5 h-3.5 shrink-0" />;
  }
}

function createLineFromMethod(
  method: PosEffectivePaymentMethodDto,
  amount: string
): SplitPaymentLine {
  return {
    paymentMethod: method.legacyEnumValue,
    methodKey: method.key,
    salesChannelPaymentMethodId: method.salesChannelPaymentMethodId,
    paymentMethodId: method.paymentMethodId,
    paymentMethodCode: method.code,
    amount,
  };
}

export function POSPaymentModal({
  isOpen,
  grandTotal,
  availableStoreCredit,
  hasCustomer,
  isSubmitting,
  onClose,
  onConfirmCheckout,
  currencySymbol = '$',
  allowSplitPayments = true,
  maxPaymentMethodsPerSale = 4,
  allowOverTenderCashOnly = true,
  requireReferenceForCard = false,
  enabledPaymentMethods,
  paymentMethods,
  channelHasConfiguredMethods = false,
  salesChannelId,
  salesChannelName,
  canManageChannelPayments = false,
  isLoadingPaymentMethods = false,
  taxSummary,
  taxTotal,
}: POSPaymentModalProps) {
  const { t, i18n } = useTranslation('pos');

  const resolvedMethods = useMemo<PosEffectivePaymentMethodDto[]>(() => {
    const base: PosEffectivePaymentMethodDto[] =
      paymentMethods !== undefined
        ? paymentMethods
        : (enabledPaymentMethods && enabledPaymentMethods.length > 0
            ? enabledPaymentMethods
            : DEFAULT_POS_PAYMENT_METHODS
          ).map((pm, idx) => ({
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

    return base.filter((m) => (m.legacyEnumValue === 'STORE_CREDIT' ? hasCustomer : true));
  }, [paymentMethods, enabledPaymentMethods, hasCustomer]);

  const methodByKey = useMemo(() => {
    const map = new Map<string, PosEffectivePaymentMethodDto>();
    for (const m of resolvedMethods) {
      map.set(m.key, m);
    }
    return map;
  }, [resolvedMethods]);

  const noActiveChannelMethods =
    channelHasConfiguredMethods && resolvedMethods.length === 0 && !isLoadingPaymentMethods;

  const [payments, setPayments] = useState<SplitPaymentLine[]>(() => {
    const first = resolvedMethods[0];
    if (first) return [createLineFromMethod(first, grandTotal)];
    return [{ paymentMethod: 'CASH', methodKey: 'CASH', amount: grandTotal }];
  });

  // Reset payment rows when modal opens
  useEffect(() => {
    if (isOpen) {
      const first = resolvedMethods[0];
      if (first) {
        setPayments([createLineFromMethod(first, grandTotal)]);
      } else {
        setPayments([]);
      }
    }
  }, [isOpen, grandTotal]);

  // Keep rows synchronized if resolvedMethods finishes loading or changes while modal is open
  useEffect(() => {
    if (!isOpen || isLoadingPaymentMethods) return;
    setPayments((prev) => {
      if (resolvedMethods.length === 0) {
        return prev.length > 0 ? [] : prev;
      }
      const allValid =
        prev.length > 0 &&
        prev.every((line) => methodByKey.has(line.methodKey ?? line.paymentMethod));
      return allValid ? prev : [createLineFromMethod(resolvedMethods[0], grandTotal)];
    });
  }, [isOpen, isLoadingPaymentMethods, resolvedMethods, methodByKey, grandTotal]);

  const totalDue = safeDecimal(grandTotal);
  const totalTendered = payments.reduce(
    (acc, p) => acc.plus(safeDecimal(p.amount)),
    new Decimal(0)
  );
  const remainingDue = Decimal.max(0, totalDue.minus(totalTendered));
  const changeDue = Decimal.max(0, totalTendered.minus(totalDue));

  const nonCashTendered = payments
    .filter((p) => {
      const cfg = methodByKey.get(p.methodKey ?? p.paymentMethod);
      const effEnum = cfg?.legacyEnumValue ?? p.paymentMethod;
      return effEnum !== 'CASH';
    })
    .reduce((acc, p) => acc.plus(safeDecimal(p.amount)), new Decimal(0));

  const overTenderNonCashViolation =
    allowOverTenderCashOnly && nonCashTendered.greaterThan(totalDue);

  const missingCardReferenceViolation =
    requireReferenceForCard &&
    payments.some((p) => p.paymentMethod === 'CARD' && !p.paymentReference?.trim());

  const missingGiftCardRefViolation = payments.some(
    (p) => p.paymentMethod === 'GIFT_CARD' && !p.paymentReference?.trim()
  );

  const missingCustomRefMethod = useMemo(() => {
    for (const p of payments) {
      const cfg = methodByKey.get(p.methodKey ?? p.paymentMethod);
      if (cfg?.requiresReference && !p.paymentReference?.trim()) {
        return cfg;
      }
    }
    return null;
  }, [payments, methodByKey]);

  const amountRangeViolation = useMemo(() => {
    for (const p of payments) {
      const cfg = methodByKey.get(p.methodKey ?? p.paymentMethod);
      if (!cfg) continue;
      const amt = safeDecimal(p.amount);
      if (amt.lessThanOrEqualTo(0)) continue;
      if (cfg.minAmount !== null && amt.lessThan(safeDecimal(cfg.minAmount))) {
        return {
          type: 'min' as const,
          method: cfg,
          limit: cfg.minAmount,
        };
      }
      if (cfg.maxAmount !== null && amt.greaterThan(safeDecimal(cfg.maxAmount))) {
        return {
          type: 'max' as const,
          method: cfg,
          limit: cfg.maxAmount,
        };
      }
    }
    return null;
  }, [payments, methodByKey]);

  const hasInvalidAmount =
    payments.length === 0 || payments.some((p) => safeDecimal(p.amount).lessThanOrEqualTo(0));

  const canAddMoreSplits =
    allowSplitPayments &&
    resolvedMethods.length > 0 &&
    payments.length < Math.max(1, maxPaymentMethodsPerSale);

  const addSplitLine = (method: PosEffectivePaymentMethodDto) => {
    if (!canAddMoreSplits) return;
    setPayments((prev) => [
      ...prev,
      createLineFromMethod(method, remainingDue.greaterThan(0) ? remainingDue.toFixed(2) : '0.00'),
    ]);
  };

  const updatePaymentLine = (idx: number, patch: Partial<SplitPaymentLine>) => {
    setPayments((prev) =>
      prev.map((line, i) => (i === idx ? { ...line, ...patch } : line))
    );
  };

  const removePaymentLine = (idx: number) => {
    setPayments((prev) => prev.filter((_, i) => i !== idx));
  };

  const getMethodDisplayLabel = (method: PosEffectivePaymentMethodDto) => {
    if (method.source === 'SALES_CHANNEL') {
      const baseLabel = getLocalizedPaymentMethodLabel(method, i18n.language);
      if (method.legacyEnumValue === 'STORE_CREDIT') {
        return `${baseLabel} (${currencySymbol}${Number(availableStoreCredit).toFixed(2)})`;
      }
      return baseLabel;
    }
    switch (method.legacyEnumValue) {
      case 'CASH':
        return t('cartOps.paymentModal.methods.CASH');
      case 'CARD':
        return t('cartOps.paymentModal.methods.CARD');
      case 'MOBILE_WALLET':
        return t('cartOps.paymentModal.methods.MOBILE_WALLET');
      case 'BANK_TRANSFER':
        return t('cartOps.paymentModal.methods.BANK_TRANSFER');
      case 'GIFT_CARD':
        return t('cartOps.paymentModal.methods.GIFT_CARD');
      case 'STORE_CREDIT':
        return t('cartOps.paymentModal.methods.STORE_CREDIT', {
          currency: currencySymbol,
          amount: Number(availableStoreCredit).toFixed(2),
        });
      default:
        return t('cartOps.paymentModal.methods.OTHER');
    }
  };

  const isConfirmDisabled =
    isSubmitting ||
    isLoadingPaymentMethods ||
    noActiveChannelMethods ||
    hasInvalidAmount ||
    remainingDue.greaterThan(0) ||
    overTenderNonCashViolation ||
    missingCardReferenceViolation ||
    missingGiftCardRefViolation ||
    Boolean(missingCustomRefMethod) ||
    Boolean(amountRangeViolation);

  return (
    <Dialog open={isOpen} onOpenChange={(nextOpen) => !nextOpen && !isSubmitting && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-xl max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader className="border-b pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pe-6">
            <DialogTitle className="text-base sm:text-lg flex items-center gap-2">
              <Banknote className="w-5 h-5 text-primary shrink-0" />
              <span>{t('cartOps.paymentModal.title')}</span>
            </DialogTitle>
            <Badge variant="outline" className="text-xs sm:text-sm font-bold tabular-nums">
              {t('cartOps.paymentModal.dueBadge', {
                currency: currencySymbol,
                amount: totalDue.toFixed(2),
              })}
            </Badge>
          </div>
          <DialogDescription>
            {t('cartOps.paymentModal.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {taxSummary && taxSummary.length > 0 && (
            <div className="rounded-md border bg-muted/20 px-3 py-2 text-xs space-y-1">
              {taxSummary.map((ts, idx) => (
                <div key={`${ts.taxCode}-${idx}`} className="flex justify-between text-muted-foreground">
                  <span>
                    {ts.taxName} ({Number(ts.appliedRate).toFixed(2)}%)
                  </span>
                  <span className="font-mono-numbers">
                    {currencySymbol}
                    {Number(ts.taxAmount).toFixed(2)}
                  </span>
                </div>
              ))}
              {taxTotal !== undefined && (
                <div className="flex justify-between font-medium pt-1 border-t border-border/60">
                  <span>{t('cartOps.cart.tax', 'Total Tax')}</span>
                  <span className="font-mono-numbers">
                    {currencySymbol}
                    {Number(taxTotal).toFixed(2)}
                  </span>
                </div>
              )}
            </div>
          )}

          {isLoadingPaymentMethods && (
            <div className="flex items-center gap-2 rounded-md border bg-muted/20 px-3 py-3 text-xs text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>{t('cartOps.paymentModal.loadingMethods')}</span>
            </div>
          )}

          {noActiveChannelMethods && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <div className="font-semibold">
                    {t('cartOps.paymentModal.noActiveChannelMethodsTitle')}
                  </div>
                  <div>
                    {t('cartOps.paymentModal.noActiveChannelMethodsDesc', {
                      channel: salesChannelName || salesChannelId || '',
                    })}
                  </div>
                </div>
              </div>
              {canManageChannelPayments && salesChannelId && (
                <Button asChild variant="outline" size="sm" className="h-7 text-xs">
                  <Link
                    to="/sales-channels/$channelId/payments"
                    params={{ channelId: salesChannelId }}
                  >
                    <Settings2 className="w-3.5 h-3.5 me-1.5" />
                    {t('cartOps.paymentModal.configureChannelPayments')}
                  </Link>
                </Button>
              )}
            </div>
          )}

          {!isLoadingPaymentMethods && !noActiveChannelMethods && (
            <div className="space-y-3">
              {payments.map((line, idx) => {
                const methodId = `payment-method-${idx}`;
                const amountId = `payment-amount-${idx}`;
                const refId = `payment-ref-${idx}`;
                const currentKey = line.methodKey ?? line.paymentMethod;
                const selectedCfg = methodByKey.get(currentKey) ?? resolvedMethods[0];
                const requiresRef = Boolean(
                  selectedCfg?.requiresReference ||
                    (requireReferenceForCard && line.paymentMethod === 'CARD') ||
                    line.paymentMethod === 'GIFT_CARD'
                );

                return (
                  <div
                    key={idx}
                    className="p-3 rounded-lg border border-border bg-muted/20 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                  >
                    <div className="sm:col-span-5 space-y-1">
                      <Label htmlFor={methodId} className="text-xs text-muted-foreground block">
                        {t('cartOps.paymentModal.tenderMethodLabel')}
                      </Label>
                      <Select
                        value={selectedCfg?.key ?? currentKey}
                        onValueChange={(val) => {
                          const picked = methodByKey.get(val);
                          if (!picked) return;
                          updatePaymentLine(idx, {
                            paymentMethod: picked.legacyEnumValue,
                            methodKey: picked.key,
                            salesChannelPaymentMethodId: picked.salesChannelPaymentMethodId,
                            paymentMethodId: picked.paymentMethodId,
                            paymentMethodCode: picked.code,
                          });
                        }}
                      >
                        <SelectTrigger id={methodId} className="h-9 text-xs">
                          <span className="flex items-center gap-1.5 truncate">
                            {selectedCfg && renderMethodIcon(selectedCfg.legacyEnumValue)}
                            <span className="truncate">
                              {selectedCfg ? getMethodDisplayLabel(selectedCfg) : currentKey}
                            </span>
                          </span>
                        </SelectTrigger>
                        <SelectContent>
                          {resolvedMethods.map((m) => (
                            <SelectItem key={m.key} value={m.key} className="text-xs">
                              <span className="flex items-center gap-2">
                                {renderMethodIcon(m.legacyEnumValue)}
                                <span>{getMethodDisplayLabel(m)}</span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="sm:col-span-4 space-y-1">
                      <Label htmlFor={amountId} className="text-xs text-muted-foreground block">
                        {t('cartOps.paymentModal.amountLabel', { currency: currencySymbol.trim() })}
                      </Label>
                      <NumberStepperInput
                        id={amountId}
                        min={0}
                        step={1}
                        precision={2}
                        value={line.amount}
                        ariaLabel={t('cartOps.paymentModal.tenderAmountAria', { index: idx + 1 })}
                        onChange={(val) => updatePaymentLine(idx, { amount: val })}
                      />
                    </div>

                    <div
                      className={
                        payments.length > 1
                          ? 'sm:col-span-2 space-y-1'
                          : 'sm:col-span-3 space-y-1'
                      }
                    >
                      <Label htmlFor={refId} className="text-xs text-muted-foreground block">
                        {line.paymentMethod === 'GIFT_CARD'
                          ? t('cartOps.paymentModal.cardRequiredLabel')
                          : requiresRef
                            ? t('cartOps.paymentModal.authRequiredLabel')
                            : t('cartOps.paymentModal.refLabel')}
                      </Label>
                      <Input
                        id={refId}
                        placeholder={t('cartOps.paymentModal.refPlaceholder')}
                        value={line.paymentReference || ''}
                        onChange={(e) =>
                          updatePaymentLine(idx, { paymentReference: e.target.value })
                        }
                        className="h-9 text-xs"
                      />
                    </div>

                    {payments.length > 1 && (
                      <div className="sm:col-span-1 flex justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removePaymentLine(idx)}
                          aria-label={t('cartOps.paymentModal.removeTenderAria', { index: idx + 1 })}
                          className="h-9 w-9 text-destructive"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {allowSplitPayments && !noActiveChannelMethods && resolvedMethods.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {resolvedMethods.map((m) => (
                <Button
                  key={m.key}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!canAddMoreSplits}
                  onClick={() => addSplitLine(m)}
                  className="gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {renderMethodIcon(m.legacyEnumValue)}
                  <span>
                    {t('cartOps.paymentModal.addMethodSplit', {
                      method: getLocalizedPaymentMethodLabel(
                        {
                          code: m.code,
                          name:
                            m.source === 'SALES_CHANNEL'
                              ? m.name
                              : t(`cartOps.paymentModal.methods.${m.legacyEnumValue}`, {
                                  defaultValue: m.name,
                                }),
                          nameAr: m.nameAr,
                        },
                        i18n.language
                      ),
                    })}
                  </span>
                </Button>
              ))}
              <span className="text-[11px] text-muted-foreground sm:ms-auto">
                {t('cartOps.paymentModal.tenderCount', {
                  count: payments.length,
                  max: maxPaymentMethodsPerSale,
                })}
              </span>
            </div>
          )}

          {(overTenderNonCashViolation ||
            missingCardReferenceViolation ||
            missingGiftCardRefViolation ||
            missingCustomRefMethod ||
            amountRangeViolation) && (
            <div role="alert" className="p-2.5 rounded border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)] text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {overTenderNonCashViolation
                  ? t('cartOps.paymentModal.overTenderPolicyError')
                  : missingGiftCardRefViolation
                    ? t('cartOps.paymentModal.giftCardRefError')
                    : missingCustomRefMethod
                      ? t('cartOps.paymentModal.refRequiredForMethodError', {
                          method: getLocalizedPaymentMethodLabel(missingCustomRefMethod, i18n.language),
                        })
                      : missingCardReferenceViolation
                        ? t('cartOps.paymentModal.cardRefPolicyError')
                        : amountRangeViolation?.type === 'min'
                          ? t('cartOps.paymentModal.minAmountViolationError', {
                              method: getLocalizedPaymentMethodLabel(amountRangeViolation.method, i18n.language),
                              currency: currencySymbol,
                              amount: Number(amountRangeViolation.limit).toFixed(2),
                            })
                          : amountRangeViolation
                            ? t('cartOps.paymentModal.maxAmountViolationError', {
                                method: getLocalizedPaymentMethodLabel(amountRangeViolation.method, i18n.language),
                                currency: currencySymbol,
                                amount: Number(amountRangeViolation.limit).toFixed(2),
                              })
                            : null}
              </span>
            </div>
          )}

          {/* Summary Bar */}
          <div aria-live="polite" className="p-3 rounded-lg bg-muted/50 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t('cartOps.paymentModal.totalTendered')}</span>
              <span className="font-semibold tabular-nums">
                {currencySymbol}
                {totalTendered.toFixed(2)}
              </span>
            </div>
            {remainingDue.greaterThan(0) && (
              <div className="flex justify-between text-[var(--status-rose-text)] font-medium">
                <span>{t('cartOps.paymentModal.remainingBalance')}</span>
                <span className="tabular-nums">
                  {currencySymbol}
                  {remainingDue.toFixed(2)}
                </span>
              </div>
            )}
            {changeDue.greaterThan(0) && (
              <div className="flex justify-between text-[var(--status-emerald-text)] font-bold">
                <span>{t('cartOps.paymentModal.changeDue')}</span>
                <span className="tabular-nums">
                  {currencySymbol}
                  {changeDue.toFixed(2)}
                </span>
              </div>
            )}
          </div>
        </div>

        <DialogFooter className="flex-col-reverse sm:flex-row gap-2 pt-3 border-t">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-full sm:w-auto"
          >
            {t('cartOps.paymentModal.cancel')}
          </Button>
          <Button
            type="button"
            disabled={isConfirmDisabled}
            onClick={() => onConfirmCheckout(payments)}
            className="w-full sm:w-auto"
          >
            <CheckCircle2 className="w-4 h-4 me-2" />
            {isSubmitting ? t('cartOps.paymentModal.posting') : t('cartOps.paymentModal.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
