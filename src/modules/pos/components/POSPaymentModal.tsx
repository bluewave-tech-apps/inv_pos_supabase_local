/**
 * POS Split Tender Payment & Thermal Receipt Modal
 * Feature: 010-transactions-management & 014-pos-management-module
 */

import React, { useEffect, useState } from 'react';
import Decimal from 'decimal.js';
import {
  Banknote,
  Wallet,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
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

export interface SplitPaymentLine {
  paymentMethod:
    | 'CASH'
    | 'CARD'
    | 'BANK_TRANSFER'
    | 'MOBILE_WALLET'
    | 'STORE_CREDIT'
    | 'GIFT_CARD'
    | 'OTHER';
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
}

const DEFAULT_METHODS: Array<SplitPaymentLine['paymentMethod']> = [
  'CASH',
  'CARD',
  'MOBILE_WALLET',
  'BANK_TRANSFER',
  'STORE_CREDIT',
  'GIFT_CARD',
];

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
}: POSPaymentModalProps) {
  const allowedSet = new Set(
    enabledPaymentMethods && enabledPaymentMethods.length > 0
      ? enabledPaymentMethods
      : DEFAULT_METHODS
  );
  const initialMethod: SplitPaymentLine['paymentMethod'] = allowedSet.has('CASH')
    ? 'CASH'
    : (Array.from(allowedSet)[0] ?? 'CASH');

  const [payments, setPayments] = useState<SplitPaymentLine[]>([
    { paymentMethod: initialMethod, amount: grandTotal },
  ]);

  useEffect(() => {
    if (isOpen) {
      setPayments([{ paymentMethod: initialMethod, amount: grandTotal }]);
    }
  }, [isOpen, grandTotal]);

  const totalDue = safeDecimal(grandTotal);
  const totalTendered = payments.reduce(
    (acc, p) => acc.plus(safeDecimal(p.amount)),
    new Decimal(0)
  );
  const remainingDue = Decimal.max(0, totalDue.minus(totalTendered));
  const changeDue = Decimal.max(0, totalTendered.minus(totalDue));

  const nonCashTendered = payments
    .filter((p) => p.paymentMethod !== 'CASH')
    .reduce((acc, p) => acc.plus(safeDecimal(p.amount)), new Decimal(0));

  const overTenderNonCashViolation =
    allowOverTenderCashOnly && nonCashTendered.greaterThan(totalDue);

  const missingCardReferenceViolation =
    requireReferenceForCard &&
    payments.some((p) => p.paymentMethod === 'CARD' && !p.paymentReference?.trim());

  const missingGiftCardRefViolation = payments.some(
    (p) => p.paymentMethod === 'GIFT_CARD' && !p.paymentReference?.trim()
  );

  const hasInvalidAmount = payments.some((p) => safeDecimal(p.amount).lessThanOrEqualTo(0));

  const canAddMoreSplits =
    allowSplitPayments && payments.length < Math.max(1, maxPaymentMethodsPerSale);

  const addSplitLine = (method: SplitPaymentLine['paymentMethod'] = 'CARD') => {
    if (!canAddMoreSplits) return;
    setPayments((prev) => [
      ...prev,
      {
        paymentMethod: method,
        amount: remainingDue.greaterThan(0) ? remainingDue.toFixed(2) : '0.00',
      },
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

  const getMethodLabel = (method: SplitPaymentLine['paymentMethod']) => {
    switch (method) {
      case 'CASH':
        return 'Cash';
      case 'CARD':
        return 'Card (POS Terminal)';
      case 'MOBILE_WALLET':
        return 'Mobile Wallet';
      case 'BANK_TRANSFER':
        return 'Bank Transfer';
      case 'GIFT_CARD':
        return 'Gift Card';
      case 'STORE_CREDIT':
        return `Store Credit (${currencySymbol}${Number(availableStoreCredit).toFixed(2)})`;
      default:
        return 'Other';
    }
  };

  const isConfirmDisabled =
    isSubmitting ||
    hasInvalidAmount ||
    remainingDue.greaterThan(0) ||
    overTenderNonCashViolation ||
    missingCardReferenceViolation ||
    missingGiftCardRefViolation;

  return (
    <Dialog open={isOpen} onOpenChange={(nextOpen) => !nextOpen && !isSubmitting && onClose()}>
      <DialogContent className="w-[95vw] sm:max-w-xl max-h-[90vh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader className="border-b pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <DialogTitle className="text-base sm:text-lg flex items-center gap-2">
              <Banknote className="w-5 h-5 text-primary shrink-0" />
              <span>Multi-Tender Payment Settlement</span>
            </DialogTitle>
            <Badge variant="outline" className="text-xs sm:text-sm font-bold tabular-nums">
              Due: {currencySymbol}
              {totalDue.toFixed(2)}
            </Badge>
          </div>
          <DialogDescription>
            Split tender across cash, card, wallet, or store credit and confirm settlement.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-3">
            {payments.map((line, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg border bg-muted/20 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
              >
                <div className="sm:col-span-5 space-y-1">
                  <Label className="text-xs text-muted-foreground block">
                    Tender Method
                  </Label>
                  <Select
                    value={line.paymentMethod}
                    onValueChange={(val) =>
                      updatePaymentLine(idx, {
                        paymentMethod: val as SplitPaymentLine['paymentMethod'],
                      })
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <span className="truncate">{getMethodLabel(line.paymentMethod)}</span>
                    </SelectTrigger>
                    <SelectContent>
                      {allowedSet.has('CASH') && <SelectItem value="CASH">Cash</SelectItem>}
                      {allowedSet.has('CARD') && (
                        <SelectItem value="CARD">Card (POS Terminal)</SelectItem>
                      )}
                      {allowedSet.has('MOBILE_WALLET') && (
                        <SelectItem value="MOBILE_WALLET">Mobile Wallet</SelectItem>
                      )}
                      {allowedSet.has('BANK_TRANSFER') && (
                        <SelectItem value="BANK_TRANSFER">Bank Transfer</SelectItem>
                      )}
                      {allowedSet.has('GIFT_CARD') && (
                        <SelectItem value="GIFT_CARD">Gift Card</SelectItem>
                      )}
                      {hasCustomer && allowedSet.has('STORE_CREDIT') && (
                        <SelectItem value="STORE_CREDIT">
                          Store Credit ({currencySymbol}
                          {Number(availableStoreCredit).toFixed(2)})
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div className="sm:col-span-4 space-y-1">
                  <Label className="text-xs text-muted-foreground block">
                    Amount ({currencySymbol.trim()})
                  </Label>
                  <NumberStepperInput
                    min={0}
                    step={1}
                    precision={2}
                    value={line.amount}
                    ariaLabel={`Tender amount ${idx + 1}`}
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
                  <Label className="text-xs text-muted-foreground block">
                    {line.paymentMethod === 'CARD' && requireReferenceForCard
                      ? 'Auth # *'
                      : line.paymentMethod === 'GIFT_CARD'
                        ? 'Card # *'
                        : 'Ref'}
                  </Label>
                  <Input
                    placeholder="Auth #"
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
                      aria-label={`Remove tender ${idx + 1}`}
                      className="h-9 w-9 text-destructive"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {allowSplitPayments && (
            <div className="flex flex-wrap items-center gap-2">
              {allowedSet.has('CARD') && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!canAddMoreSplits}
                  onClick={() => addSplitLine('CARD')}
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Add Card Split
                </Button>
              )}
              {allowedSet.has('MOBILE_WALLET') && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!canAddMoreSplits}
                  onClick={() => addSplitLine('MOBILE_WALLET')}
                >
                  <Wallet className="w-3.5 h-3.5 mr-1" />
                  Add Wallet Split
                </Button>
              )}
              <span className="text-[11px] text-muted-foreground sm:ml-auto">
                {payments.length} / {maxPaymentMethodsPerSale} tenders
              </span>
            </div>
          )}

          {(overTenderNonCashViolation ||
            missingCardReferenceViolation ||
            missingGiftCardRefViolation) && (
            <div className="p-2.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {overTenderNonCashViolation
                  ? 'POS policy restricts over-tendering (change due) to Cash payments only.'
                  : missingCardReferenceViolation
                    ? 'POS policy requires an authorization reference number for Card payments.'
                    : 'Gift Card payment requires entering the Gift Card number in the Ref field.'}
              </span>
            </div>
          )}

          {/* Summary Bar */}
          <div className="p-3 rounded-lg bg-muted/50 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Tendered:</span>
              <span className="font-semibold tabular-nums">
                {currencySymbol}
                {totalTendered.toFixed(2)}
              </span>
            </div>
            {remainingDue.greaterThan(0) && (
              <div className="flex justify-between text-destructive font-medium">
                <span>Remaining Balance:</span>
                <span className="tabular-nums">
                  {currencySymbol}
                  {remainingDue.toFixed(2)}
                </span>
              </div>
            )}
            {changeDue.greaterThan(0) && (
              <div className="flex justify-between text-emerald-600 font-bold">
                <span>Change Due to Customer:</span>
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
            Cancel
          </Button>
          <Button
            type="button"
            disabled={isConfirmDisabled}
            onClick={() => onConfirmCheckout(payments)}
            className="w-full sm:w-auto"
          >
            <CheckCircle2 className="w-4 h-4 mr-2" />
            {isSubmitting ? 'Posting Sale...' : 'Confirm & Post Receipt'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
