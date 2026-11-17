/**
 * POS Split Tender Payment & Thermal Receipt Modal
 * Feature: 010-transactions-management & 014-pos-management-module
 */

import React, { useEffect, useState } from 'react';
import Decimal from 'decimal.js';
import {
  Banknote,
  CreditCard,
  Wallet,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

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

  if (!isOpen) return null;

  const totalDue = new Decimal(grandTotal || '0');
  const totalTendered = payments.reduce(
    (acc, p) => acc.plus(new Decimal(p.amount || '0')),
    new Decimal(0)
  );
  const remainingDue = Decimal.max(0, totalDue.minus(totalTendered));
  const changeDue = Decimal.max(0, totalTendered.minus(totalDue));

  const nonCashTendered = payments
    .filter((p) => p.paymentMethod !== 'CASH')
    .reduce((acc, p) => acc.plus(new Decimal(p.amount || '0')), new Decimal(0));

  const overTenderNonCashViolation =
    allowOverTenderCashOnly && nonCashTendered.greaterThan(totalDue);

  const missingCardReferenceViolation =
    requireReferenceForCard &&
    payments.some((p) => p.paymentMethod === 'CARD' && !p.paymentReference?.trim());

  const missingGiftCardRefViolation = payments.some(
    (p) => p.paymentMethod === 'GIFT_CARD' && !p.paymentReference?.trim()
  );

  const canAddMoreSplits =
    allowSplitPayments && payments.length < Math.max(1, maxPaymentMethodsPerSale);

  const addSplitLine = (method: SplitPaymentLine['paymentMethod'] = 'CARD') => {
    if (!canAddMoreSplits) return;
    setPayments((prev) => [
      ...prev,
      {
        paymentMethod: method,
        amount: remainingDue.greaterThan(0) ? remainingDue.toFixed(4) : '0.0000',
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

  const isConfirmDisabled =
    isSubmitting ||
    remainingDue.greaterThan(0) ||
    overTenderNonCashViolation ||
    missingCardReferenceViolation ||
    missingGiftCardRefViolation;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <Card className="w-full max-w-lg shadow-xl">
        <CardHeader className="border-b">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg flex items-center gap-2">
              <Banknote className="w-5 h-5 text-primary" />
              Multi-Tender Payment Settlement
            </CardTitle>
            <Badge variant="outline" className="text-sm font-bold">
              Due: {currencySymbol}
              {totalDue.toFixed(2)}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-4 space-y-4">
          <div className="space-y-3">
            {payments.map((line, idx) => (
              <div
                key={idx}
                className="p-3 rounded-lg border bg-muted/20 grid grid-cols-12 gap-2 items-end"
              >
                <div className="col-span-5">
                  <label className="text-xs text-muted-foreground block mb-1">
                    Tender Method
                  </label>
                  <select
                    value={line.paymentMethod}
                    onChange={(e) =>
                      updatePaymentLine(idx, {
                        paymentMethod: e.target.value as SplitPaymentLine['paymentMethod'],
                      })
                    }
                    className="w-full h-9 rounded-md border bg-background px-2 text-xs"
                  >
                    {allowedSet.has('CASH') && <option value="CASH">Cash</option>}
                    {allowedSet.has('CARD') && <option value="CARD">Card (POS Terminal)</option>}
                    {allowedSet.has('MOBILE_WALLET') && (
                      <option value="MOBILE_WALLET">Mobile Wallet</option>
                    )}
                    {allowedSet.has('BANK_TRANSFER') && (
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                    )}
                    {allowedSet.has('GIFT_CARD') && <option value="GIFT_CARD">Gift Card</option>}
                    {hasCustomer && allowedSet.has('STORE_CREDIT') && (
                      <option value="STORE_CREDIT">
                        Store Credit ({currencySymbol}
                        {Number(availableStoreCredit).toFixed(2)})
                      </option>
                    )}
                  </select>
                </div>

                <div className="col-span-4">
                  <label className="text-xs text-muted-foreground block mb-1">
                    Amount ({currencySymbol})
                  </label>
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={line.amount}
                    onChange={(e) => updatePaymentLine(idx, { amount: e.target.value })}
                    className="h-9 text-xs font-mono"
                  />
                </div>

                <div className="col-span-2">
                  <label className="text-xs text-muted-foreground block mb-1">
                    {line.paymentMethod === 'CARD' && requireReferenceForCard
                      ? 'Auth # *'
                      : line.paymentMethod === 'GIFT_CARD'
                        ? 'Card # *'
                        : 'Ref'}
                  </label>
                  <Input
                    placeholder="Auth #"
                    value={line.paymentReference || ''}
                    onChange={(e) =>
                      updatePaymentLine(idx, { paymentReference: e.target.value })
                    }
                    className="h-9 text-xs"
                  />
                </div>

                <div className="col-span-1 flex justify-end">
                  {payments.length > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removePaymentLine(idx)}
                      className="h-9 w-9 p-0 text-destructive"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  )}
                </div>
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
              <span className="text-[11px] text-muted-foreground ml-auto">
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
              <span className="font-semibold">
                {currencySymbol}
                {totalTendered.toFixed(2)}
              </span>
            </div>
            {remainingDue.greaterThan(0) && (
              <div className="flex justify-between text-destructive font-medium">
                <span>Remaining Balance:</span>
                <span>
                  {currencySymbol}
                  {remainingDue.toFixed(2)}
                </span>
              </div>
            )}
            {changeDue.greaterThan(0) && (
              <div className="flex justify-between text-emerald-600 font-bold">
                <span>Change Due to Customer:</span>
                <span>
                  {currencySymbol}
                  {changeDue.toFixed(2)}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t">
            <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              disabled={isConfirmDisabled}
              onClick={() => onConfirmCheckout(payments)}
            >
              <CheckCircle2 className="w-4 h-4 mr-2" />
              {isSubmitting ? 'Posting Sale...' : 'Confirm & Post Receipt'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
